import { formatMoney, type CurrencyCode } from "@/lib/money";

interface SaleItem {
  id: string;
  itemType: string;
  itemName: string;
  qty: number;
  totalCents: number;
}

interface SaleRecord {
  id: string;
  closedAt: Date | null;
  totalCents: number;
  items: SaleItem[];
}

interface Props {
  sales: SaleRecord[];
  currency?: CurrencyCode;
}

export function SalesHistory({ sales, currency = "COP" }: Props) {
  const formatCOP = (n: number) => formatMoney(n, currency);
  if (sales.length === 0) {
    return (
      <p className="m-0 text-sm text-color-secondary">
        Este cliente aún no tiene ventas registradas.
      </p>
    );
  }

  return (
    <div className="flex flex-column gap-3">
      {sales.map((sale) => (
        <div
          key={sale.id}
          className="rounded-xl border border-border bg-card px-4 py-3"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs text-color-secondary">
              {sale.closedAt
                ? new Date(sale.closedAt).toLocaleString("es-CO", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "—"}
            </span>
            <span className="text-sm font-bold text-primary">
              {formatCOP(sale.totalCents)}
            </span>
          </div>
          <ul className="m-0 list-none p-0 flex flex-column gap-1">
            {sale.items.map((item) => (
              <li key={item.id} className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2">
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                      item.itemType === "service"
                        ? "bg-blue-100 text-blue-700"
                        : item.itemType === "custom"
                          ? "bg-purple-100 text-purple-700"
                          : "bg-green-100 text-green-700"
                    }`}
                  >
                    {item.itemType === "service"
                      ? "Servicio"
                      : item.itemType === "custom"
                        ? "Personalizada"
                        : "Producto"}
                  </span>
                  <span>{item.itemName}</span>
                  {item.qty > 1 && (
                    <span className="text-color-secondary">× {item.qty}</span>
                  )}
                </span>
                <span className="text-color-secondary text-xs">
                  {formatCOP(item.totalCents)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
