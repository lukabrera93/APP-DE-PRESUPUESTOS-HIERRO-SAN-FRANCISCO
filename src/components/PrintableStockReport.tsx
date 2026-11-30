import React from 'react';
import { Material } from '../types';
import { formatGs, formatQty, safeNum } from '../utils/format';

interface PrintableStockReportProps {
  materials: Material[];
  reportRef?: React.RefObject<HTMLDivElement | null>;
}

export const PrintableStockReport: React.FC<PrintableStockReportProps> = ({
  materials,
  reportRef,
}) => {
  const totalValue = materials.reduce(
    (sum, m) => sum + safeNum(m.stock, 0) * safeNum(m.price, 0),
    0
  );
  const todayFormatted = new Date().toLocaleDateString('es-PY');

  return (
    <div className="rounded-xl border border-slate-200 dark:border-[#232C3B] bg-slate-100 dark:bg-[#0E131C] p-2 sm:p-4">
      <div ref={reportRef} className="print-paper mx-auto shadow-xs">
        <h1>Informe de stock</h1>
        <div className="print-meta">
          <div>Fecha: {todayFormatted}</div>
          <div>Materiales registrados: {materials.length}</div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Material</th>
              <th className="num-col">Existencia</th>
              <th className="num-col">Precio</th>
              <th className="num-col">Valor</th>
            </tr>
          </thead>
          <tbody>
            {materials.length === 0 ? (
              <tr>
                <td colSpan={4}>Sin materiales registrados.</td>
              </tr>
            ) : (
              materials.map((m) => (
                <tr key={m.id}>
                  <td>{m.name}</td>
                  <td className="num-col">{formatQty(m.stock)}</td>
                  <td className="num-col">{formatGs(m.price)}</td>
                  <td className="num-col">{formatGs(safeNum(m.stock, 0) * safeNum(m.price, 0))}</td>
                </tr>
              ))
            )}
            <tr className="total-row">
              <td colSpan={3} className="num-col">
                VALOR TOTAL
              </td>
              <td className="num-col">{formatGs(totalValue)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};
