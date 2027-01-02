-- 議案本文PDFのテキストを、会議録の当局説明が出る前の解説材料として保存する。
--
-- 会議録は会期終了後しばらく公開されないため、開会中の議案は解説の材料が無い。
-- 議案本文PDF（提案理由を含む）を代わりの材料にし、会議録が出たら作り直す。
-- 本文は長いため bills には持たせず別テーブルにする（web は bills を * で読む）。
create table bill_document_texts (
  bill_id uuid primary key references bills (id) on delete cascade,
  source_url text not null,
  content_hash text not null,
  text text not null,
  fetched_at timestamptz not null default now()
);

alter table bill_document_texts enable row level security;

comment on table bill_document_texts is
  '議案本文PDFから抽出したテキスト。会議録の当局説明が無い議案の解説材料に使う';

-- 解説を何から生成したか。人が編集した解説や既存の解説は null。
-- bill_document から生成した解説は、会議録の当局説明が出たら作り直す。
alter table bill_contents
  add column generated_from text
  check (generated_from in ('minutes', 'bill_document'));

comment on column bill_contents.generated_from is
  '解説の生成材料。minutes=会議録の当局説明、bill_document=議案本文PDF、null=人の編集または不明';
