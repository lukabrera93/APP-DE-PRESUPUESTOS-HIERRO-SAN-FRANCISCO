import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  DocumentData,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AppBackupPayload,
  Budget,
  BudgetLine,
  Material,
  SCHEMA_LIMITS,
  ThemePreference,
  UserProfile,
} from '../types';
import {
  calcLinesTotal,
  clampString,
  generateFirestoreId,
  safeNum,
  sanitizeId,
  todayISO,
} from '../utils/format';

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function mapMaterial(id: string, data: DocumentData): Material {
  return {
    id,
    ownerId: String(data.ownerId ?? ''),
    name: String(data.name ?? ''),
    price: safeNum(data.price, 0),
    margin: safeNum(data.margin, 0),
    stock: safeNum(data.stock, 0),
    createdAt: timestampToMs(data.createdAt),
    updatedAt: timestampToMs(data.updatedAt),
  };
}

function mapBudget(id: string, data: DocumentData): Budget {
  return {
    id,
    ownerId: String(data.ownerId ?? ''),
    client: String(data.client ?? ''),
    maker: String(data.maker ?? ''),
    date: String(data.date ?? todayISO()),
    status: data.status === 'confirmed' ? 'confirmed' : 'draft',
    totalAmount: safeNum(data.totalAmount, 0),
    lineCount: safeNum(data.lineCount, 0),
    stockShortages: Array.isArray(data.stockShortages)
      ? data.stockShortages.map((s) => String(s))
      : undefined,
    confirmedAt: data.confirmedAt ? timestampToMs(data.confirmedAt) : undefined,
    createdAt: timestampToMs(data.createdAt),
    updatedAt: timestampToMs(data.updatedAt),
  };
}

function mapBudgetLine(id: string, data: DocumentData): BudgetLine {
  return {
    id,
    ownerId: String(data.ownerId ?? ''),
    budgetId: String(data.budgetId ?? ''),
    materialId: String(data.materialId ?? ''),
    name: String(data.name ?? ''),
    qty: safeNum(data.qty, 1),
    price: safeNum(data.price, 0),
    margin: safeNum(data.margin, 0),
    order: safeNum(data.order, 0),
    createdAt: timestampToMs(data.createdAt),
    updatedAt: timestampToMs(data.updatedAt),
  };
}

function mapUserProfile(data: DocumentData): UserProfile {
  const pref = data.themePreference;
  return {
    ownerId: String(data.ownerId ?? ''),
    displayName: typeof data.displayName === 'string' ? data.displayName : '',
    defaultMaker: typeof data.defaultMaker === 'string' ? data.defaultMaker : '',
    themePreference: pref === 'light' || pref === 'dark' ? pref : 'auto',
    lastBackupAt: typeof data.lastBackupAt === 'number' ? data.lastBackupAt : undefined,
    createdAt: timestampToMs(data.createdAt),
    updatedAt: timestampToMs(data.updatedAt),
  };
}

// --- User Profile ---

export async function ensureUserProfile(
  uid: string,
  displayName: string,
  fallbackTheme: ThemePreference
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const cleanName = clampString(displayName.trim(), SCHEMA_LIMITS.DISPLAY_NAME_MAX);
      await setDoc(ref, {
        ownerId: uid,
        displayName: cleanName,
        defaultMaker: cleanName,
        themePreference: fallbackTheme,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : '';
    if (msg.includes('client is offline') || msg.includes('unavailable')) {
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void
): () => void {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapUserProfile(snap.data({ serverTimestamps: 'estimate' })));
    },
    (error) => handleFirestoreError(error, OperationType.GET, path)
  );
}

export async function updateUserProfile(
  uid: string,
  patch: Partial<Pick<UserProfile, 'themePreference' | 'defaultMaker' | 'lastBackupAt'>>
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.themePreference !== undefined) {
      payload.themePreference = patch.themePreference;
    }
    if (patch.defaultMaker !== undefined) {
      payload.defaultMaker = clampString(patch.defaultMaker, SCHEMA_LIMITS.DISPLAY_NAME_MAX);
    }
    if (patch.lastBackupAt !== undefined && Number.isFinite(patch.lastBackupAt) && patch.lastBackupAt >= 0) {
      payload.lastBackupAt = patch.lastBackupAt;
    }
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Materials ---

export function subscribeMaterials(
  uid: string,
  onData: (materials: Material[]) => void
): () => void {
  const path = 'materials';
  const q = query(collection(db, path), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => mapMaterial(d.id, d.data({ serverTimestamps: 'estimate' })));
      list.sort((a, b) => a.name.localeCompare(b.name, 'es'));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function createMaterial(
  uid: string,
  input: { name: string; price: number; margin: number; stock?: number }
): Promise<string> {
  const id = generateFirestoreId('mat');
  const path = `materials/${id}`;
  const cleanName = clampString(input.name.trim(), SCHEMA_LIMITS.NAME_MAX);
  if (!cleanName) throw new Error('El nombre del material es obligatorio.');

  try {
    await setDoc(doc(db, 'materials', id), {
      ownerId: uid,
      name: cleanName,
      price: Math.max(0, safeNum(input.price, 0)),
      margin: Math.max(-100, Math.min(10000, safeNum(input.margin, 0))),
      stock: safeNum(input.stock ?? 0, 0),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMaterialDetails(
  materialId: string,
  patch: { name: string; price: number; margin: number }
): Promise<void> {
  const path = `materials/${materialId}`;
  const cleanName = clampString(patch.name.trim(), SCHEMA_LIMITS.NAME_MAX);
  if (!cleanName) return;

  try {
    await updateDoc(doc(db, 'materials', materialId), {
      name: cleanName,
      price: Math.max(0, safeNum(patch.price, 0)),
      margin: Math.max(-100, Math.min(10000, safeNum(patch.margin, 0))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adjustMaterialStock(
  material: Material,
  deltaQty: number,
  newPrice?: number
): Promise<void> {
  const path = `materials/${material.id}`;
  const nextStock = Number((safeNum(material.stock, 0) + safeNum(deltaQty, 0)).toFixed(6));
  const payload: Record<string, unknown> = {
    stock: nextStock,
    updatedAt: serverTimestamp(),
  };
  if (newPrice !== undefined && Number.isFinite(newPrice)) {
    payload.price = Math.max(0, newPrice);
  }
  try {
    await updateDoc(doc(db, 'materials', material.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMaterial(materialId: string): Promise<void> {
  const path = `materials/${materialId}`;
  try {
    await deleteDoc(doc(db, 'materials', materialId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Budgets & Lines ---

export function subscribeBudgets(
  uid: string,
  onData: (budgets: Budget[]) => void
): () => void {
  const path = 'budgets';
  const q = query(collection(db, path), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => mapBudget(d.id, d.data({ serverTimestamps: 'estimate' })));
      list.sort((a, b) => b.updatedAt - a.updatedAt);
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeBudgetLines(
  uid: string,
  budgetId: string,
  onData: (lines: BudgetLine[]) => void
): () => void {
  const path = `budgets/${budgetId}/lines`;
  const q = query(collection(db, 'budgets', budgetId, 'lines'), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => mapBudgetLine(d.id, d.data({ serverTimestamps: 'estimate' })));
      list.sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function createDraftBudget(
  uid: string,
  initial?: { client?: string; maker?: string; date?: string }
): Promise<string> {
  const id = generateFirestoreId('bud');
  const path = `budgets/${id}`;
  const dateStr = initial?.date && SCHEMA_LIMITS.DATE_PATTERN.test(initial.date) ? initial.date : todayISO();
  try {
    await setDoc(doc(db, 'budgets', id), {
      ownerId: uid,
      client: clampString(initial?.client ?? '', SCHEMA_LIMITS.CLIENT_MAX),
      maker: clampString(initial?.maker ?? '', SCHEMA_LIMITS.MAKER_MAX),
      date: dateStr,
      status: 'draft',
      totalAmount: 0,
      lineCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDraftBudgetMeta(
  budgetId: string,
  patch: { client: string; maker: string; date: string }
): Promise<void> {
  const path = `budgets/${budgetId}`;
  const validDate = SCHEMA_LIMITS.DATE_PATTERN.test(patch.date) ? patch.date : todayISO();
  try {
    await updateDoc(doc(db, 'budgets', budgetId), {
      client: clampString(patch.client, SCHEMA_LIMITS.CLIENT_MAX),
      maker: clampString(patch.maker, SCHEMA_LIMITS.MAKER_MAX),
      date: validDate,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addBudgetLine(
  uid: string,
  budgetId: string,
  currentLines: BudgetLine[],
  material: Material,
  qty: number
): Promise<void> {
  if (currentLines.length >= SCHEMA_LIMITS.MAX_LINES_PER_BUDGET) {
    throw new Error(`Máximo ${SCHEMA_LIMITS.MAX_LINES_PER_BUDGET} líneas por presupuesto.`);
  }
  const lineId = generateFirestoreId('line');
  const path = `budgets/${budgetId}/lines/${lineId}`;
  const validQty = Math.max(0.0001, safeNum(qty, 1));
  const nextOrder = currentLines.length > 0 ? Math.max(...currentLines.map((l) => l.order)) + 1 : 0;

  const newLineDraft = {
    qty: validQty,
    price: material.price,
    margin: material.margin,
  };
  const nextTotal = calcLinesTotal([...currentLines, newLineDraft]);
  const nextCount = currentLines.length + 1;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'budgets', budgetId, 'lines', lineId), {
      ownerId: uid,
      budgetId,
      materialId: sanitizeId(material.id),
      name: clampString(material.name, SCHEMA_LIMITS.NAME_MAX),
      qty: validQty,
      price: Math.max(0, material.price),
      margin: Math.max(-100, Math.min(10000, material.margin)),
      order: nextOrder,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'budgets', budgetId), {
      totalAmount: nextTotal,
      lineCount: nextCount,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateBudgetLine(
  budgetId: string,
  lineId: string,
  currentLines: BudgetLine[],
  patch: { qty: number; price: number; margin: number }
): Promise<void> {
  const path = `budgets/${budgetId}/lines/${lineId}`;
  const validQty = Math.max(0.0001, safeNum(patch.qty, 1));
  const validPrice = Math.max(0, safeNum(patch.price, 0));
  const validMargin = Math.max(-100, Math.min(10000, safeNum(patch.margin, 0)));

  const updatedLines = currentLines.map((l) =>
    l.id === lineId ? { ...l, qty: validQty, price: validPrice, margin: validMargin } : l
  );
  const nextTotal = calcLinesTotal(updatedLines);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'budgets', budgetId, 'lines', lineId), {
      qty: validQty,
      price: validPrice,
      margin: validMargin,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'budgets', budgetId), {
      totalAmount: nextTotal,
      lineCount: updatedLines.length,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteBudgetLine(
  budgetId: string,
  lineId: string,
  currentLines: BudgetLine[]
): Promise<void> {
  const path = `budgets/${budgetId}/lines/${lineId}`;
  const remaining = currentLines.filter((l) => l.id !== lineId);
  const nextTotal = calcLinesTotal(remaining);

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'budgets', budgetId, 'lines', lineId));
    batch.update(doc(db, 'budgets', budgetId), {
      totalAmount: nextTotal,
      lineCount: remaining.length,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function confirmBudgetSale(
  budget: Budget,
  lines: BudgetLine[],
  materials: Material[]
): Promise<string[]> {
  if (budget.status === 'confirmed' || lines.length === 0) return [];
  const path = `budgets/${budget.id}`;

  // Aggregate stock deductions per material ID
  const deductions = new Map<string, { material: Material; qty: number }>();
  for (const line of lines) {
    const mat =
      materials.find((m) => m.id === line.materialId) ||
      materials.find((m) => m.name.toLowerCase() === line.name.toLowerCase());
    if (!mat) continue;
    const prev = deductions.get(mat.id);
    deductions.set(mat.id, {
      material: mat,
      qty: (prev?.qty ?? 0) + safeNum(line.qty, 0),
    });
  }

  const shortages: string[] = [];
  const totalAmount = calcLinesTotal(lines);

  try {
    const batch = writeBatch(db);
    for (const { material, qty } of deductions.values()) {
      const nextStock = Number((safeNum(material.stock, 0) - qty).toFixed(6));
      if (nextStock < 0) {
        shortages.push(clampString(material.name, SCHEMA_LIMITS.NAME_MAX));
      }
      batch.update(doc(db, 'materials', material.id), {
        stock: nextStock,
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(doc(db, 'budgets', budget.id), {
      status: 'confirmed',
      confirmedAt: serverTimestamp(),
      stockShortages: shortages.slice(0, SCHEMA_LIMITS.MAX_SHORTAGES),
      totalAmount,
      lineCount: lines.length,
      client: clampString(budget.client, SCHEMA_LIMITS.CLIENT_MAX),
      maker: clampString(budget.maker, SCHEMA_LIMITS.MAKER_MAX),
      date: SCHEMA_LIMITS.DATE_PATTERN.test(budget.date) ? budget.date : todayISO(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return shortages;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchBudgetLinesOnce(uid: string, budgetId: string): Promise<BudgetLine[]> {
  const path = `budgets/${budgetId}/lines`;
  try {
    const q = query(collection(db, 'budgets', budgetId, 'lines'), where('ownerId', '==', uid));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => mapBudgetLine(d.id, d.data()));
    list.sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function duplicateBudgetAsDraft(
  uid: string,
  sourceBudget: Budget,
  sourceLines: BudgetLine[]
): Promise<string> {
  const newBudgetId = generateFirestoreId('bud');
  const path = `budgets/${newBudgetId}`;
  const totalAmount = calcLinesTotal(sourceLines);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'budgets', newBudgetId), {
      ownerId: uid,
      client: clampString(sourceBudget.client, SCHEMA_LIMITS.CLIENT_MAX),
      maker: clampString(sourceBudget.maker, SCHEMA_LIMITS.MAKER_MAX),
      date: todayISO(),
      status: 'draft',
      totalAmount,
      lineCount: sourceLines.length,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    sourceLines.slice(0, SCHEMA_LIMITS.MAX_LINES_PER_BUDGET).forEach((line, idx) => {
      const lineId = generateFirestoreId('line');
      batch.set(doc(db, 'budgets', newBudgetId, 'lines', lineId), {
        ownerId: uid,
        budgetId: newBudgetId,
        materialId: sanitizeId(line.materialId || 'custom'),
        name: clampString(line.name, SCHEMA_LIMITS.NAME_MAX),
        qty: Math.max(0.0001, safeNum(line.qty, 1)),
        price: Math.max(0, safeNum(line.price, 0)),
        margin: Math.max(-100, Math.min(10000, safeNum(line.margin, 0))),
        order: idx,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
    return newBudgetId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteDraftBudget(uid: string, budgetId: string): Promise<void> {
  const path = `budgets/${budgetId}`;
  try {
    const lines = await fetchBudgetLinesOnce(uid, budgetId);
    const batch = writeBatch(db);
    for (const line of lines) {
      batch.delete(doc(db, 'budgets', budgetId, 'lines', line.id));
    }
    batch.delete(doc(db, 'budgets', budgetId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Backup Export & Restore ---

export async function buildFullBackupPayload(
  uid: string,
  materials: Material[],
  budgets: Budget[],
  activeBudget: Budget | null,
  activeLines: BudgetLine[]
): Promise<AppBackupPayload> {
  const budgetEntries = await Promise.all(
    budgets.map(async (b) => {
      const lines = await fetchBudgetLinesOnce(uid, b.id);
      return {
        client: b.client,
        maker: b.maker,
        date: b.date,
        status: b.status,
        lines: lines.map((l, idx) => ({
          materialId: l.materialId,
          name: l.name,
          qty: l.qty,
          price: l.price,
          margin: l.margin,
          order: idx,
        })),
      };
    })
  );

  return {
    app: 'presupuestos',
    v: 2,
    exportedAt: new Date().toISOString(),
    mats: materials.map((m) => ({
      id: m.id,
      name: m.name,
      price: m.price,
      margin: m.margin,
      stock: m.stock,
    })),
    doc: activeBudget
      ? {
          client: activeBudget.client,
          maker: activeBudget.maker,
          date: activeBudget.date,
          confirmed: activeBudget.status === 'confirmed',
          lines: activeLines.map((l) => ({
            id: l.materialId,
            name: l.name,
            qty: l.qty,
            price: l.price,
            margin: l.margin,
          })),
        }
      : { client: '', maker: '', date: todayISO(), lines: [] },
    budgets: budgetEntries,
  };
}

export async function importBackupToFirestore(
  uid: string,
  payload: AppBackupPayload
): Promise<{ materialsCount: number; budgetsCount: number; activeBudgetId: string | null }> {
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
  const materialIdMap = new Map<string, string>();
  let materialsCount = 0;
  let budgetsCount = 0;
  let activeBudgetId: string | null = null;

  for (const rawMat of payload.mats) {
    const cleanName = clampString(String(rawMat.name ?? '').trim(), SCHEMA_LIMITS.NAME_MAX);
    if (!cleanName) continue;
    const newMatId = generateFirestoreId('mat');
    if (rawMat.id) {
      materialIdMap.set(String(rawMat.id), newMatId);
    }
    materialsCount += 1;
    ops.push((batch) => {
      batch.set(doc(db, 'materials', newMatId), {
        ownerId: uid,
        name: cleanName,
        price: Math.max(0, safeNum(rawMat.price, 0)),
        margin: Math.max(-100, Math.min(10000, safeNum(rawMat.margin, 0))),
        stock: safeNum(rawMat.stock, 0),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  }

  const budgetsToImport = Array.isArray(payload.budgets) && payload.budgets.length > 0
    ? payload.budgets
    : payload.doc && (payload.doc.lines?.length || payload.doc.client)
      ? [
          {
            client: payload.doc.client ?? '',
            maker: payload.doc.maker ?? '',
            date: payload.doc.date ?? todayISO(),
            status: (payload.doc.confirmed ? 'confirmed' : 'draft') as 'draft' | 'confirmed',
            lines: (payload.doc.lines ?? []).map((l, idx) => ({
              materialId: String(l.id ?? ''),
              name: String(l.name ?? 'Producto'),
              qty: Math.max(0.0001, safeNum(l.qty, 1)),
              price: Math.max(0, safeNum(l.price, 0)),
              margin: Math.max(-100, Math.min(10000, safeNum(l.margin, 0))),
              order: idx,
            })),
          },
        ]
      : [];

  const confirmedConfirmOps: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  for (const b of budgetsToImport) {
    const budgetId = generateFirestoreId('bud');
    if (!activeBudgetId) activeBudgetId = budgetId;
    budgetsCount += 1;
    const validDate = b.date && SCHEMA_LIMITS.DATE_PATTERN.test(b.date) ? b.date : todayISO();
    const lines = (b.lines ?? []).slice(0, SCHEMA_LIMITS.MAX_LINES_PER_BUDGET);
    const totalAmount = calcLinesTotal(lines);

    ops.push((batch) => {
      batch.set(doc(db, 'budgets', budgetId), {
        ownerId: uid,
        client: clampString(String(b.client ?? ''), SCHEMA_LIMITS.CLIENT_MAX),
        maker: clampString(String(b.maker ?? ''), SCHEMA_LIMITS.MAKER_MAX),
        date: validDate,
        status: 'draft',
        totalAmount,
        lineCount: lines.length,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    lines.forEach((l, idx) => {
      const lineId = generateFirestoreId('line');
      const mappedMatId = materialIdMap.get(String(l.materialId)) || sanitizeId(String(l.materialId || 'custom'));
      const cleanLineName = clampString(String(l.name ?? 'Producto').trim() || 'Producto', SCHEMA_LIMITS.NAME_MAX);
      ops.push((batch) => {
        batch.set(doc(db, 'budgets', budgetId, 'lines', lineId), {
          ownerId: uid,
          budgetId,
          materialId: mappedMatId,
          name: cleanLineName,
          qty: Math.max(0.0001, safeNum(l.qty, 1)),
          price: Math.max(0, safeNum(l.price, 0)),
          margin: Math.max(-100, Math.min(10000, safeNum(l.margin, 0))),
          order: idx,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    });

    if (b.status === 'confirmed' && lines.length > 0) {
      confirmedConfirmOps.push((batch) => {
        batch.update(doc(db, 'budgets', budgetId), {
          status: 'confirmed',
          confirmedAt: serverTimestamp(),
          stockShortages: [],
          updatedAt: serverTimestamp(),
        });
      });
    }
  }

  try {
    // Commit in chunks of 400 to stay safely below Firestore 500-op batch cap
    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(db);
      ops.slice(i, i + 400).forEach((fn) => fn(batch));
      await batch.commit();
    }
    for (let i = 0; i < confirmedConfirmOps.length; i += 400) {
      const batch = writeBatch(db);
      confirmedConfirmOps.slice(i, i + 400).forEach((fn) => fn(batch));
      await batch.commit();
    }
    return { materialsCount, budgetsCount, activeBudgetId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'backup-import');
  }
}
