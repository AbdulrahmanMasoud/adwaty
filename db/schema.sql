\restrict dbmate

-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: admin_sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.admin_sessions (
    token_hash text NOT NULL,
    user_id bigint NOT NULL,
    verified boolean DEFAULT false NOT NULL,
    ip text,
    user_agent text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL
);


--
-- Name: admin_users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.admin_users (
    id bigint NOT NULL,
    email text NOT NULL,
    name text DEFAULT ''::text NOT NULL,
    password_hash text NOT NULL,
    totp_secret text,
    totp_enabled boolean DEFAULT false NOT NULL,
    totp_last_step bigint,
    disabled boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    last_login_at timestamp with time zone,
    CONSTRAINT admin_users_email_check CHECK (((email = lower(email)) AND (length(email) <= 254)))
);


--
-- Name: admin_users_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.admin_users ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.admin_users_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: calc_reports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.calc_reports (
    id bigint NOT NULL,
    tool_id text NOT NULL,
    locale text NOT NULL,
    message text NOT NULL,
    email text,
    inputs jsonb DEFAULT '[]'::jsonb NOT NULL,
    results text DEFAULT ''::text NOT NULL,
    rules jsonb DEFAULT '[]'::jsonb NOT NULL,
    status text DEFAULT 'new'::text NOT NULL,
    admin_note text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    resolved_at timestamp with time zone,
    handled_by bigint,
    CONSTRAINT calc_reports_email_check CHECK (((email IS NULL) OR ((email = lower(email)) AND (length(email) <= 254)))),
    CONSTRAINT calc_reports_message_check CHECK (((length(message) >= 3) AND (length(message) <= 2000))),
    CONSTRAINT calc_reports_status_check CHECK ((status = ANY (ARRAY['new'::text, 'checking'::text, 'fixed'::text, 'not_a_bug'::text, 'duplicate'::text])))
);


--
-- Name: calc_reports_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.calc_reports ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.calc_reports_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: notify_signups; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notify_signups (
    id bigint NOT NULL,
    email text NOT NULL,
    tool_id text NOT NULL,
    locale text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    notified_at timestamp with time zone,
    CONSTRAINT notify_signups_email_check CHECK (((email = lower(email)) AND (length(email) <= 254)))
);


--
-- Name: notify_signups_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.notify_signups ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.notify_signups_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: rule_history; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.rule_history (
    id bigint NOT NULL,
    rule_id text NOT NULL,
    rule jsonb,
    action text NOT NULL,
    note text,
    user_id bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT rule_history_action_check CHECK ((action = ANY (ARRAY['edit'::text, 'reviewed'::text, 'restore'::text, 'reset'::text])))
);


--
-- Name: rule_history_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.rule_history ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.rule_history_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: rule_overrides; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.rule_overrides (
    rule_id text NOT NULL,
    rule jsonb NOT NULL,
    updated_by bigint,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: schema_migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.schema_migrations (
    version character varying NOT NULL
);


--
-- Name: admin_sessions admin_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_sessions
    ADD CONSTRAINT admin_sessions_pkey PRIMARY KEY (token_hash);


--
-- Name: admin_users admin_users_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_users
    ADD CONSTRAINT admin_users_email_key UNIQUE (email);


--
-- Name: admin_users admin_users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_users
    ADD CONSTRAINT admin_users_pkey PRIMARY KEY (id);


--
-- Name: calc_reports calc_reports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.calc_reports
    ADD CONSTRAINT calc_reports_pkey PRIMARY KEY (id);


--
-- Name: notify_signups notify_signups_email_tool_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notify_signups
    ADD CONSTRAINT notify_signups_email_tool_key UNIQUE (email, tool_id);


--
-- Name: notify_signups notify_signups_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notify_signups
    ADD CONSTRAINT notify_signups_pkey PRIMARY KEY (id);


--
-- Name: rule_history rule_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rule_history
    ADD CONSTRAINT rule_history_pkey PRIMARY KEY (id);


--
-- Name: rule_overrides rule_overrides_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rule_overrides
    ADD CONSTRAINT rule_overrides_pkey PRIMARY KEY (rule_id);


--
-- Name: schema_migrations schema_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schema_migrations
    ADD CONSTRAINT schema_migrations_pkey PRIMARY KEY (version);


--
-- Name: admin_sessions_expiry_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX admin_sessions_expiry_idx ON public.admin_sessions USING btree (expires_at);


--
-- Name: admin_sessions_user_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX admin_sessions_user_idx ON public.admin_sessions USING btree (user_id);


--
-- Name: calc_reports_open_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX calc_reports_open_idx ON public.calc_reports USING btree (created_at DESC) WHERE (status = ANY (ARRAY['new'::text, 'checking'::text]));


--
-- Name: calc_reports_tool_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX calc_reports_tool_idx ON public.calc_reports USING btree (tool_id, created_at DESC);


--
-- Name: notify_signups_pending_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notify_signups_pending_idx ON public.notify_signups USING btree (tool_id) WHERE (notified_at IS NULL);


--
-- Name: rule_history_rule_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX rule_history_rule_idx ON public.rule_history USING btree (rule_id, created_at DESC);


--
-- Name: admin_sessions admin_sessions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_sessions
    ADD CONSTRAINT admin_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.admin_users(id) ON DELETE CASCADE;


--
-- Name: calc_reports calc_reports_handled_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.calc_reports
    ADD CONSTRAINT calc_reports_handled_by_fkey FOREIGN KEY (handled_by) REFERENCES public.admin_users(id) ON DELETE SET NULL;


--
-- Name: rule_history rule_history_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rule_history
    ADD CONSTRAINT rule_history_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.admin_users(id) ON DELETE SET NULL;


--
-- Name: rule_overrides rule_overrides_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rule_overrides
    ADD CONSTRAINT rule_overrides_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.admin_users(id) ON DELETE SET NULL;


--
-- PostgreSQL database dump complete
--

\unrestrict dbmate


--
-- Dbmate schema migrations
--

INSERT INTO public.schema_migrations (version) VALUES
    ('20261129120000'),
    ('20261130120000'),
    ('20261201070000');
