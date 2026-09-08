CREATE TABLE public.public_lead_chat_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_token_hash text NOT NULL UNIQUE CHECK (length(visitor_token_hash) = 64),
  lead_id uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.public_lead_chat_sessions TO service_role;
ALTER TABLE public.public_lead_chat_sessions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.public_lead_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.public_lead_chat_sessions(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 12000),
  ordinal integer NOT NULL CHECK (ordinal > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, ordinal)
);
GRANT ALL ON public.public_lead_chat_messages TO service_role;
ALTER TABLE public.public_lead_chat_messages ENABLE ROW LEVEL SECURITY;

CREATE INDEX public_lead_chat_messages_session_order_idx
  ON public.public_lead_chat_messages(session_id, ordinal);
CREATE INDEX public_lead_chat_sessions_updated_at_idx
  ON public.public_lead_chat_sessions(updated_at DESC);

CREATE OR REPLACE FUNCTION public.touch_public_lead_chat_session()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  UPDATE public.public_lead_chat_sessions
  SET updated_at = now()
  WHERE id = NEW.session_id;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.touch_public_lead_chat_session() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.touch_public_lead_chat_session() TO service_role;

CREATE TRIGGER touch_public_lead_chat_session_after_message
AFTER INSERT ON public.public_lead_chat_messages
FOR EACH ROW EXECUTE FUNCTION public.touch_public_lead_chat_session();