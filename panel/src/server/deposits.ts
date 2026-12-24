type Row = {
  id: string; amount: string; bank_reference: string; status: string; receipt_data?: string | null; has_receipt?: boolean;
  created_at: Date | string; decided_at: Date | string | null; decided_note: string | null; user_email?: string;
};

// İstemciye giden şekil (idempotency anahtarı ve user_id dışarı verilmez).
export function shapeRequest(r: Row) {
  return {
    id: r.id,
    amount: r.amount,
    bankReference: r.bank_reference,
    status: r.status as "PENDING" | "APPROVED" | "REJECTED",
    hasReceipt: r.has_receipt ?? Boolean(r.receipt_data),
    createdAt: r.created_at,
    decidedAt: r.decided_at,
    decidedNote: r.decided_note,
    ...(r.user_email ? { userEmail: r.user_email } : {}),
  };
}
