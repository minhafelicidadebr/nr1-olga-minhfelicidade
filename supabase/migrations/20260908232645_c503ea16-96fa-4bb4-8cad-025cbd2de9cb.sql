CREATE POLICY "No direct access to public chat sessions"
ON public.public_lead_chat_sessions
FOR ALL
TO anon, authenticated
USING (false)
WITH CHECK (false);

CREATE POLICY "No direct access to public chat messages"
ON public.public_lead_chat_messages
FOR ALL
TO anon, authenticated
USING (false)
WITH CHECK (false);