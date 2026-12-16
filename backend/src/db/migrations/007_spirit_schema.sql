CREATE TABLE IF NOT EXISTS spirit_meditation_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    practice_name TEXT NOT NULL,
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
    theme TEXT,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_spirit_meditation_user_completed
    ON spirit_meditation_logs (user_id, completed_at DESC);

CREATE TABLE IF NOT EXISTS spirit_intentions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    intention_text TEXT NOT NULL,
    tradition_title TEXT,
    calendar_event_id UUID REFERENCES calendar_events(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_spirit_intentions_user_created
    ON spirit_intentions (user_id, created_at DESC);
