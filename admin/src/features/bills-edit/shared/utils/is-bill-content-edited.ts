type BillContentText = { title: string; summary: string; content: string };

/**
 * 保存しようとしている解説が、既存の解説から書き換えられているかを判定する。
 * 既存の解説が無ければ、新しく書いたものとして編集ありとみなす。
 */
export function isBillContentEdited(
  existing: BillContentText | null,
  next: BillContentText
): boolean {
  if (!existing) return true;
  return (
    existing.title !== next.title ||
    existing.summary !== next.summary ||
    existing.content !== next.content
  );
}
