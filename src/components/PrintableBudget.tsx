import React from 'react';
import { Budget, BudgetLine } from '../types';
import { calcLinesTotal, calcLineTotal, calcUnitPrice, formatGs, formatQty, formatShortDate } from '../utils/format';

interface PrintableBudgetProps {
  budget: Pick<Budget, 'client' | 'maker' | 'date' | 'status'>;
  lines: Array<Pick<BudgetLine, 'name' | 'qty' | 'price' | 'margin'>>;
  docRef?: React.RefObject<HTMLDivElement | null>;
}

export const PrintableBudget: React.FC<PrintableBudgetProps> = ({
  budget,
  lines,
  docRef,
}) => {
  const total = calcLinesTotal(lines);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-[#232C3B] bg-slate-100 dark:bg-[#0E131C] p-2 sm:p-4">
      <div ref={docRef} className="print-paper mx-auto shadow-xs">
        <h1>Presupuesto</h1>
        <div className="print-meta">
          <div>
            Cliente: <strong>{budget.client.trim() || '—'}</strong>
          </div>
          <div>
            Elaborado por: <strong>{budget.maker.trim() || '—'}</strong>
          </div>
          <div>Fecha: {formatShortDate(budget.date)}</div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Producto</th>
              <th className="num-col">Cant.</th>
              <th className="num-col">P. unitario</th>
              <th className="num-col">Total</th>
            </tr>
          </thead>
          <tbody>
            {lines.length === 0 ? (
              <tr>
                <td colSpan={4}>Sin productos cargados aún.</td>
              </tr>
            ) : (
              lines.map((line, index) => (
                <tr key={index}>
                  <td>{line.name}</td>
                  <td className="num-col">{formatQty(line.qty)}</td>
                  <td className="num-col">{formatGs(calcUnitPrice(line.price, line.margin))}</td>
                  <td className="num-col">{formatGs(calcLineTotal(line))}</td>
                </tr>
              ))
            )}
            <tr className="total-row">
              <td colSpan={3} className="num-col">
                TOTAL
              </td>
              <td className="num-col">{formatGs(total)}</td>
            </tr>
          </tbody>
        </table>

        <div className="print-footer">
          <span>
            Estado: {budget.status === 'confirmed' ? 'Venta confirmada' : 'Presupuesto'}
          </span>
          <span>{lines.length} {lines.length === 1 ? 'ítem' : 'ítems'}</span>
        </div>
      </div>
    </div>
  );
};
