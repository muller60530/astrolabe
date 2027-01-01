-- Suivi du compte : recherche des rapports par compte, univers et date (gros comptes multi-univers)
CREATE INDEX IF NOT EXISTS journal_user_uni ON journal_entry (user_id, universe_id, happened_at DESC);
