-- Schema of Payload's tables, dumped after src/migrations ran on an empty database.
-- Test fixture only. Regenerate with pg_dump --schema-only --schema=public.

CREATE TYPE public.enum__prompts_v_version_content_rating AS ENUM (
    'general',
    'teen',
    'mature'
);

CREATE TYPE public.enum__prompts_v_version_status AS ENUM (
    'draft',
    'published'
);

CREATE TYPE public.enum__prompts_v_version_tools_fit AS ENUM (
    'great',
    'good'
);

CREATE TYPE public.enum_prompts_content_rating AS ENUM (
    'general',
    'teen',
    'mature'
);

CREATE TYPE public.enum_prompts_status AS ENUM (
    'draft',
    'published'
);

CREATE TYPE public.enum_prompts_tools_fit AS ENUM (
    'great',
    'good'
);

CREATE TABLE public._prompts_v (
    id integer NOT NULL,
    parent_id integer,
    version_title character varying,
    version_slug character varying,
    version_blurb character varying,
    version_subject_id integer,
    version_art_style_id integer,
    version_content_type_id integer,
    version_content_type_uses_steps boolean DEFAULT false,
    version_cover_image_id integer,
    version_reference_required boolean DEFAULT false,
    version_reference_note character varying,
    version_prompt_text character varying,
    version_quick_answer character varying,
    version_article_heading character varying,
    version_article_body jsonb,
    version_seo_meta_title character varying,
    version_seo_meta_description character varying,
    version_verification_verified_by_id integer,
    version_verification_last_verified timestamp(3) with time zone,
    version_updated_at timestamp(3) with time zone,
    version_created_at timestamp(3) with time zone,
    version__status public.enum__prompts_v_version_status DEFAULT 'draft'::public.enum__prompts_v_version_status,
    created_at timestamp(3) with time zone DEFAULT now() NOT NULL,
    updated_at timestamp(3) with time zone DEFAULT now() NOT NULL,
    latest boolean,
    version_content_rating public.enum__prompts_v_version_content_rating DEFAULT 'general'::public.enum__prompts_v_version_content_rating,
    version_published_at timestamp(3) with time zone,
    version_reference_image_id integer
);

CREATE SEQUENCE public._prompts_v_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public._prompts_v_id_seq OWNED BY public._prompts_v.id;

CREATE TABLE public._prompts_v_rels (
    id integer NOT NULL,
    "order" integer,
    parent_id integer NOT NULL,
    path character varying NOT NULL,
    prompts_id integer
);

CREATE SEQUENCE public._prompts_v_rels_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public._prompts_v_rels_id_seq OWNED BY public._prompts_v_rels.id;

CREATE TABLE public._prompts_v_version_example_results (
    _order integer NOT NULL,
    _parent_id integer NOT NULL,
    id integer NOT NULL,
    image_id integer,
    note character varying,
    _uuid character varying
);

CREATE SEQUENCE public._prompts_v_version_example_results_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public._prompts_v_version_example_results_id_seq OWNED BY public._prompts_v_version_example_results.id;

CREATE TABLE public._prompts_v_version_faqs (
    _order integer NOT NULL,
    _parent_id integer NOT NULL,
    id integer NOT NULL,
    question character varying,
    answer character varying,
    _uuid character varying
);

CREATE SEQUENCE public._prompts_v_version_faqs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public._prompts_v_version_faqs_id_seq OWNED BY public._prompts_v_version_faqs.id;

CREATE TABLE public._prompts_v_version_steps (
    _order integer NOT NULL,
    _parent_id integer NOT NULL,
    id integer NOT NULL,
    label character varying,
    note character varying,
    prompt_text character varying,
    example_result_id integer,
    _uuid character varying
);

CREATE SEQUENCE public._prompts_v_version_steps_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public._prompts_v_version_steps_id_seq OWNED BY public._prompts_v_version_steps.id;

CREATE TABLE public._prompts_v_version_tools (
    _order integer NOT NULL,
    _parent_id integer NOT NULL,
    id integer NOT NULL,
    tool_id integer,
    fit public.enum__prompts_v_version_tools_fit DEFAULT 'good'::public.enum__prompts_v_version_tools_fit,
    _uuid character varying
);

CREATE SEQUENCE public._prompts_v_version_tools_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public._prompts_v_version_tools_id_seq OWNED BY public._prompts_v_version_tools.id;

CREATE TABLE public.ad_settings (
    id integer NOT NULL,
    enabled boolean DEFAULT false,
    leaderboard_code character varying,
    in_content_code character varying,
    sidebar_code character varying,
    updated_at timestamp(3) with time zone,
    created_at timestamp(3) with time zone
);

CREATE SEQUENCE public.ad_settings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.ad_settings_id_seq OWNED BY public.ad_settings.id;

CREATE TABLE public.art_styles (
    id integer NOT NULL,
    name character varying NOT NULL,
    slug character varying,
    color_hex character varying,
    sort_order numeric DEFAULT 0,
    updated_at timestamp(3) with time zone DEFAULT now() NOT NULL,
    created_at timestamp(3) with time zone DEFAULT now() NOT NULL
);

CREATE SEQUENCE public.art_styles_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.art_styles_id_seq OWNED BY public.art_styles.id;

CREATE TABLE public.art_styles_word_choice_guide_helps (
    _order integer NOT NULL,
    _parent_id integer NOT NULL,
    id character varying NOT NULL,
    word character varying
);

CREATE TABLE public.art_styles_word_choice_guide_hurts (
    _order integer NOT NULL,
    _parent_id integer NOT NULL,
    id character varying NOT NULL,
    word character varying
);

CREATE TABLE public.content_types (
    id integer NOT NULL,
    name character varying NOT NULL,
    slug character varying,
    uses_steps boolean DEFAULT false,
    sort_order numeric DEFAULT 0,
    updated_at timestamp(3) with time zone DEFAULT now() NOT NULL,
    created_at timestamp(3) with time zone DEFAULT now() NOT NULL
);

CREATE SEQUENCE public.content_types_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.content_types_id_seq OWNED BY public.content_types.id;

CREATE TABLE public.customers (
    id integer NOT NULL,
    name character varying NOT NULL,
    updated_at timestamp(3) with time zone DEFAULT now() NOT NULL,
    created_at timestamp(3) with time zone DEFAULT now() NOT NULL,
    email character varying NOT NULL,
    reset_password_token character varying,
    reset_password_expiration timestamp(3) with time zone,
    salt character varying,
    hash character varying,
    login_attempts numeric DEFAULT 0,
    lock_until timestamp(3) with time zone
);

CREATE SEQUENCE public.customers_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.customers_id_seq OWNED BY public.customers.id;

CREATE TABLE public.customers_rels (
    id integer NOT NULL,
    "order" integer,
    parent_id integer NOT NULL,
    path character varying NOT NULL,
    prompts_id integer
);

CREATE SEQUENCE public.customers_rels_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.customers_rels_id_seq OWNED BY public.customers_rels.id;

CREATE TABLE public.customers_sessions (
    _order integer NOT NULL,
    _parent_id integer NOT NULL,
    id character varying NOT NULL,
    created_at timestamp(3) with time zone,
    expires_at timestamp(3) with time zone NOT NULL
);

CREATE TABLE public.media (
    id integer NOT NULL,
    alt character varying NOT NULL,
    updated_at timestamp(3) with time zone DEFAULT now() NOT NULL,
    created_at timestamp(3) with time zone DEFAULT now() NOT NULL,
    url character varying,
    thumbnail_u_r_l character varying,
    filename character varying,
    mime_type character varying,
    filesize numeric,
    width numeric,
    height numeric,
    focal_x numeric,
    focal_y numeric,
    sizes_thumbnail_url character varying,
    sizes_thumbnail_width numeric,
    sizes_thumbnail_height numeric,
    sizes_thumbnail_mime_type character varying,
    sizes_thumbnail_filesize numeric,
    sizes_thumbnail_filename character varying,
    sizes_card_url character varying,
    sizes_card_width numeric,
    sizes_card_height numeric,
    sizes_card_mime_type character varying,
    sizes_card_filesize numeric,
    sizes_card_filename character varying
);

CREATE SEQUENCE public.media_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.media_id_seq OWNED BY public.media.id;

CREATE TABLE public.payload_kv (
    id integer NOT NULL,
    key character varying NOT NULL,
    data jsonb NOT NULL
);

CREATE SEQUENCE public.payload_kv_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.payload_kv_id_seq OWNED BY public.payload_kv.id;

CREATE TABLE public.payload_locked_documents (
    id integer NOT NULL,
    global_slug character varying,
    updated_at timestamp(3) with time zone DEFAULT now() NOT NULL,
    created_at timestamp(3) with time zone DEFAULT now() NOT NULL
);

CREATE SEQUENCE public.payload_locked_documents_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.payload_locked_documents_id_seq OWNED BY public.payload_locked_documents.id;

CREATE TABLE public.payload_locked_documents_rels (
    id integer NOT NULL,
    "order" integer,
    parent_id integer NOT NULL,
    path character varying NOT NULL,
    users_id integer,
    media_id integer,
    subjects_id integer,
    art_styles_id integer,
    tools_id integer,
    content_types_id integer,
    prompts_id integer,
    customers_id integer
);

CREATE SEQUENCE public.payload_locked_documents_rels_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.payload_locked_documents_rels_id_seq OWNED BY public.payload_locked_documents_rels.id;

CREATE TABLE public.payload_migrations (
    id integer NOT NULL,
    name character varying,
    batch numeric,
    updated_at timestamp(3) with time zone DEFAULT now() NOT NULL,
    created_at timestamp(3) with time zone DEFAULT now() NOT NULL
);

CREATE SEQUENCE public.payload_migrations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.payload_migrations_id_seq OWNED BY public.payload_migrations.id;

CREATE TABLE public.payload_preferences (
    id integer NOT NULL,
    key character varying,
    value jsonb,
    updated_at timestamp(3) with time zone DEFAULT now() NOT NULL,
    created_at timestamp(3) with time zone DEFAULT now() NOT NULL
);

CREATE SEQUENCE public.payload_preferences_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.payload_preferences_id_seq OWNED BY public.payload_preferences.id;

CREATE TABLE public.payload_preferences_rels (
    id integer NOT NULL,
    "order" integer,
    parent_id integer NOT NULL,
    path character varying NOT NULL,
    users_id integer,
    customers_id integer
);

CREATE SEQUENCE public.payload_preferences_rels_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.payload_preferences_rels_id_seq OWNED BY public.payload_preferences_rels.id;

CREATE TABLE public.prompts (
    id integer NOT NULL,
    title character varying,
    slug character varying,
    blurb character varying,
    subject_id integer,
    art_style_id integer,
    content_type_id integer,
    content_type_uses_steps boolean DEFAULT false,
    cover_image_id integer,
    reference_required boolean DEFAULT false,
    reference_note character varying,
    prompt_text character varying,
    quick_answer character varying,
    article_heading character varying,
    article_body jsonb,
    seo_meta_title character varying,
    seo_meta_description character varying,
    verification_verified_by_id integer,
    verification_last_verified timestamp(3) with time zone,
    updated_at timestamp(3) with time zone DEFAULT now() NOT NULL,
    created_at timestamp(3) with time zone DEFAULT now() NOT NULL,
    _status public.enum_prompts_status DEFAULT 'draft'::public.enum_prompts_status,
    content_rating public.enum_prompts_content_rating DEFAULT 'general'::public.enum_prompts_content_rating,
    published_at timestamp(3) with time zone,
    reference_image_id integer
);

CREATE TABLE public.prompts_example_results (
    _order integer NOT NULL,
    _parent_id integer NOT NULL,
    id character varying NOT NULL,
    image_id integer,
    note character varying
);

CREATE TABLE public.prompts_faqs (
    _order integer NOT NULL,
    _parent_id integer NOT NULL,
    id character varying NOT NULL,
    question character varying,
    answer character varying
);

CREATE SEQUENCE public.prompts_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.prompts_id_seq OWNED BY public.prompts.id;

CREATE TABLE public.prompts_rels (
    id integer NOT NULL,
    "order" integer,
    parent_id integer NOT NULL,
    path character varying NOT NULL,
    prompts_id integer
);

CREATE SEQUENCE public.prompts_rels_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.prompts_rels_id_seq OWNED BY public.prompts_rels.id;

CREATE TABLE public.prompts_steps (
    _order integer NOT NULL,
    _parent_id integer NOT NULL,
    id character varying NOT NULL,
    label character varying,
    note character varying,
    prompt_text character varying,
    example_result_id integer
);

CREATE TABLE public.prompts_tools (
    _order integer NOT NULL,
    _parent_id integer NOT NULL,
    id character varying NOT NULL,
    tool_id integer,
    fit public.enum_prompts_tools_fit DEFAULT 'good'::public.enum_prompts_tools_fit
);

CREATE TABLE public.site_settings (
    id integer NOT NULL,
    logo_id integer,
    favicon_id integer,
    updated_at timestamp(3) with time zone,
    created_at timestamp(3) with time zone
);

CREATE SEQUENCE public.site_settings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.site_settings_id_seq OWNED BY public.site_settings.id;

CREATE TABLE public.subjects (
    id integer NOT NULL,
    name character varying NOT NULL,
    slug character varying,
    description character varying,
    color_hex character varying,
    sort_order numeric DEFAULT 0,
    icon_id integer,
    updated_at timestamp(3) with time zone DEFAULT now() NOT NULL,
    created_at timestamp(3) with time zone DEFAULT now() NOT NULL
);

CREATE SEQUENCE public.subjects_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.subjects_id_seq OWNED BY public.subjects.id;

CREATE TABLE public.tools (
    id integer NOT NULL,
    name character varying NOT NULL,
    slug character varying,
    vendor character varying,
    sort_order numeric DEFAULT 0,
    supports_reference_image boolean DEFAULT true,
    supports_chains boolean DEFAULT false,
    active boolean DEFAULT true,
    updated_at timestamp(3) with time zone DEFAULT now() NOT NULL,
    created_at timestamp(3) with time zone DEFAULT now() NOT NULL
);

CREATE SEQUENCE public.tools_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.tools_id_seq OWNED BY public.tools.id;

CREATE TABLE public.users (
    id integer NOT NULL,
    name character varying,
    updated_at timestamp(3) with time zone DEFAULT now() NOT NULL,
    created_at timestamp(3) with time zone DEFAULT now() NOT NULL,
    email character varying NOT NULL,
    reset_password_token character varying,
    reset_password_expiration timestamp(3) with time zone,
    salt character varying,
    hash character varying,
    login_attempts numeric DEFAULT 0,
    lock_until timestamp(3) with time zone
);

CREATE SEQUENCE public.users_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;

CREATE TABLE public.users_sessions (
    _order integer NOT NULL,
    _parent_id integer NOT NULL,
    id character varying NOT NULL,
    created_at timestamp(3) with time zone,
    expires_at timestamp(3) with time zone NOT NULL
);

ALTER TABLE ONLY public._prompts_v ALTER COLUMN id SET DEFAULT nextval('public._prompts_v_id_seq'::regclass);

ALTER TABLE ONLY public._prompts_v_rels ALTER COLUMN id SET DEFAULT nextval('public._prompts_v_rels_id_seq'::regclass);

ALTER TABLE ONLY public._prompts_v_version_example_results ALTER COLUMN id SET DEFAULT nextval('public._prompts_v_version_example_results_id_seq'::regclass);

ALTER TABLE ONLY public._prompts_v_version_faqs ALTER COLUMN id SET DEFAULT nextval('public._prompts_v_version_faqs_id_seq'::regclass);

ALTER TABLE ONLY public._prompts_v_version_steps ALTER COLUMN id SET DEFAULT nextval('public._prompts_v_version_steps_id_seq'::regclass);

ALTER TABLE ONLY public._prompts_v_version_tools ALTER COLUMN id SET DEFAULT nextval('public._prompts_v_version_tools_id_seq'::regclass);

ALTER TABLE ONLY public.ad_settings ALTER COLUMN id SET DEFAULT nextval('public.ad_settings_id_seq'::regclass);

ALTER TABLE ONLY public.art_styles ALTER COLUMN id SET DEFAULT nextval('public.art_styles_id_seq'::regclass);

ALTER TABLE ONLY public.content_types ALTER COLUMN id SET DEFAULT nextval('public.content_types_id_seq'::regclass);

ALTER TABLE ONLY public.customers ALTER COLUMN id SET DEFAULT nextval('public.customers_id_seq'::regclass);

ALTER TABLE ONLY public.customers_rels ALTER COLUMN id SET DEFAULT nextval('public.customers_rels_id_seq'::regclass);

ALTER TABLE ONLY public.media ALTER COLUMN id SET DEFAULT nextval('public.media_id_seq'::regclass);

ALTER TABLE ONLY public.payload_kv ALTER COLUMN id SET DEFAULT nextval('public.payload_kv_id_seq'::regclass);

ALTER TABLE ONLY public.payload_locked_documents ALTER COLUMN id SET DEFAULT nextval('public.payload_locked_documents_id_seq'::regclass);

ALTER TABLE ONLY public.payload_locked_documents_rels ALTER COLUMN id SET DEFAULT nextval('public.payload_locked_documents_rels_id_seq'::regclass);

ALTER TABLE ONLY public.payload_migrations ALTER COLUMN id SET DEFAULT nextval('public.payload_migrations_id_seq'::regclass);

ALTER TABLE ONLY public.payload_preferences ALTER COLUMN id SET DEFAULT nextval('public.payload_preferences_id_seq'::regclass);

ALTER TABLE ONLY public.payload_preferences_rels ALTER COLUMN id SET DEFAULT nextval('public.payload_preferences_rels_id_seq'::regclass);

ALTER TABLE ONLY public.prompts ALTER COLUMN id SET DEFAULT nextval('public.prompts_id_seq'::regclass);

ALTER TABLE ONLY public.prompts_rels ALTER COLUMN id SET DEFAULT nextval('public.prompts_rels_id_seq'::regclass);

ALTER TABLE ONLY public.site_settings ALTER COLUMN id SET DEFAULT nextval('public.site_settings_id_seq'::regclass);

ALTER TABLE ONLY public.subjects ALTER COLUMN id SET DEFAULT nextval('public.subjects_id_seq'::regclass);

ALTER TABLE ONLY public.tools ALTER COLUMN id SET DEFAULT nextval('public.tools_id_seq'::regclass);

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);

ALTER TABLE ONLY public._prompts_v
    ADD CONSTRAINT _prompts_v_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public._prompts_v_rels
    ADD CONSTRAINT _prompts_v_rels_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public._prompts_v_version_example_results
    ADD CONSTRAINT _prompts_v_version_example_results_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public._prompts_v_version_faqs
    ADD CONSTRAINT _prompts_v_version_faqs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public._prompts_v_version_steps
    ADD CONSTRAINT _prompts_v_version_steps_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public._prompts_v_version_tools
    ADD CONSTRAINT _prompts_v_version_tools_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.ad_settings
    ADD CONSTRAINT ad_settings_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.art_styles
    ADD CONSTRAINT art_styles_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.art_styles_word_choice_guide_helps
    ADD CONSTRAINT art_styles_word_choice_guide_helps_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.art_styles_word_choice_guide_hurts
    ADD CONSTRAINT art_styles_word_choice_guide_hurts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.content_types
    ADD CONSTRAINT content_types_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.customers_rels
    ADD CONSTRAINT customers_rels_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.customers_sessions
    ADD CONSTRAINT customers_sessions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.media
    ADD CONSTRAINT media_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.payload_kv
    ADD CONSTRAINT payload_kv_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.payload_locked_documents
    ADD CONSTRAINT payload_locked_documents_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.payload_locked_documents_rels
    ADD CONSTRAINT payload_locked_documents_rels_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.payload_migrations
    ADD CONSTRAINT payload_migrations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.payload_preferences
    ADD CONSTRAINT payload_preferences_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.payload_preferences_rels
    ADD CONSTRAINT payload_preferences_rels_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.prompts_example_results
    ADD CONSTRAINT prompts_example_results_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.prompts_faqs
    ADD CONSTRAINT prompts_faqs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.prompts
    ADD CONSTRAINT prompts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.prompts_rels
    ADD CONSTRAINT prompts_rels_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.prompts_steps
    ADD CONSTRAINT prompts_steps_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.prompts_tools
    ADD CONSTRAINT prompts_tools_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.site_settings
    ADD CONSTRAINT site_settings_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.subjects
    ADD CONSTRAINT subjects_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tools
    ADD CONSTRAINT tools_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.users_sessions
    ADD CONSTRAINT users_sessions_pkey PRIMARY KEY (id);

CREATE INDEX _prompts_v_created_at_idx ON public._prompts_v USING btree (created_at);

CREATE INDEX _prompts_v_latest_idx ON public._prompts_v USING btree (latest);

CREATE INDEX _prompts_v_parent_idx ON public._prompts_v USING btree (parent_id);

CREATE INDEX _prompts_v_rels_order_idx ON public._prompts_v_rels USING btree ("order");

CREATE INDEX _prompts_v_rels_parent_idx ON public._prompts_v_rels USING btree (parent_id);

CREATE INDEX _prompts_v_rels_path_idx ON public._prompts_v_rels USING btree (path);

CREATE INDEX _prompts_v_rels_prompts_id_idx ON public._prompts_v_rels USING btree (prompts_id);

CREATE INDEX _prompts_v_updated_at_idx ON public._prompts_v USING btree (updated_at);

CREATE INDEX _prompts_v_version_example_results_image_idx ON public._prompts_v_version_example_results USING btree (image_id);

CREATE INDEX _prompts_v_version_example_results_order_idx ON public._prompts_v_version_example_results USING btree (_order);

CREATE INDEX _prompts_v_version_example_results_parent_id_idx ON public._prompts_v_version_example_results USING btree (_parent_id);

CREATE INDEX _prompts_v_version_faqs_order_idx ON public._prompts_v_version_faqs USING btree (_order);

CREATE INDEX _prompts_v_version_faqs_parent_id_idx ON public._prompts_v_version_faqs USING btree (_parent_id);

CREATE INDEX _prompts_v_version_steps_example_result_idx ON public._prompts_v_version_steps USING btree (example_result_id);

CREATE INDEX _prompts_v_version_steps_order_idx ON public._prompts_v_version_steps USING btree (_order);

CREATE INDEX _prompts_v_version_steps_parent_id_idx ON public._prompts_v_version_steps USING btree (_parent_id);

CREATE INDEX _prompts_v_version_tools_order_idx ON public._prompts_v_version_tools USING btree (_order);

CREATE INDEX _prompts_v_version_tools_parent_id_idx ON public._prompts_v_version_tools USING btree (_parent_id);

CREATE INDEX _prompts_v_version_tools_tool_idx ON public._prompts_v_version_tools USING btree (tool_id);

CREATE INDEX _prompts_v_version_verification_version_verification_ver_idx ON public._prompts_v USING btree (version_verification_verified_by_id);

CREATE INDEX _prompts_v_version_version__status_idx ON public._prompts_v USING btree (version__status);

CREATE INDEX _prompts_v_version_version_art_style_idx ON public._prompts_v USING btree (version_art_style_id);

CREATE INDEX _prompts_v_version_version_content_type_idx ON public._prompts_v USING btree (version_content_type_id);

CREATE INDEX _prompts_v_version_version_cover_image_idx ON public._prompts_v USING btree (version_cover_image_id);

CREATE INDEX _prompts_v_version_version_created_at_idx ON public._prompts_v USING btree (version_created_at);

CREATE INDEX _prompts_v_version_version_reference_image_idx ON public._prompts_v USING btree (version_reference_image_id);

CREATE INDEX _prompts_v_version_version_slug_idx ON public._prompts_v USING btree (version_slug);

CREATE INDEX _prompts_v_version_version_subject_idx ON public._prompts_v USING btree (version_subject_id);

CREATE INDEX _prompts_v_version_version_updated_at_idx ON public._prompts_v USING btree (version_updated_at);

CREATE INDEX art_styles_created_at_idx ON public.art_styles USING btree (created_at);

CREATE UNIQUE INDEX art_styles_name_idx ON public.art_styles USING btree (name);

CREATE UNIQUE INDEX art_styles_slug_idx ON public.art_styles USING btree (slug);

CREATE INDEX art_styles_updated_at_idx ON public.art_styles USING btree (updated_at);

CREATE INDEX art_styles_word_choice_guide_helps_order_idx ON public.art_styles_word_choice_guide_helps USING btree (_order);

CREATE INDEX art_styles_word_choice_guide_helps_parent_id_idx ON public.art_styles_word_choice_guide_helps USING btree (_parent_id);

CREATE INDEX art_styles_word_choice_guide_hurts_order_idx ON public.art_styles_word_choice_guide_hurts USING btree (_order);

CREATE INDEX art_styles_word_choice_guide_hurts_parent_id_idx ON public.art_styles_word_choice_guide_hurts USING btree (_parent_id);

CREATE INDEX content_types_created_at_idx ON public.content_types USING btree (created_at);

CREATE UNIQUE INDEX content_types_name_idx ON public.content_types USING btree (name);

CREATE UNIQUE INDEX content_types_slug_idx ON public.content_types USING btree (slug);

CREATE INDEX content_types_updated_at_idx ON public.content_types USING btree (updated_at);

CREATE INDEX customers_created_at_idx ON public.customers USING btree (created_at);

CREATE UNIQUE INDEX customers_email_idx ON public.customers USING btree (email);

CREATE INDEX customers_rels_order_idx ON public.customers_rels USING btree ("order");

CREATE INDEX customers_rels_parent_idx ON public.customers_rels USING btree (parent_id);

CREATE INDEX customers_rels_path_idx ON public.customers_rels USING btree (path);

CREATE INDEX customers_rels_prompts_id_idx ON public.customers_rels USING btree (prompts_id);

CREATE INDEX customers_sessions_order_idx ON public.customers_sessions USING btree (_order);

CREATE INDEX customers_sessions_parent_id_idx ON public.customers_sessions USING btree (_parent_id);

CREATE INDEX customers_updated_at_idx ON public.customers USING btree (updated_at);

CREATE INDEX media_created_at_idx ON public.media USING btree (created_at);

CREATE UNIQUE INDEX media_filename_idx ON public.media USING btree (filename);

CREATE INDEX media_sizes_card_sizes_card_filename_idx ON public.media USING btree (sizes_card_filename);

CREATE INDEX media_sizes_thumbnail_sizes_thumbnail_filename_idx ON public.media USING btree (sizes_thumbnail_filename);

CREATE INDEX media_updated_at_idx ON public.media USING btree (updated_at);

CREATE UNIQUE INDEX payload_kv_key_idx ON public.payload_kv USING btree (key);

CREATE INDEX payload_locked_documents_created_at_idx ON public.payload_locked_documents USING btree (created_at);

CREATE INDEX payload_locked_documents_global_slug_idx ON public.payload_locked_documents USING btree (global_slug);

CREATE INDEX payload_locked_documents_rels_art_styles_id_idx ON public.payload_locked_documents_rels USING btree (art_styles_id);

CREATE INDEX payload_locked_documents_rels_content_types_id_idx ON public.payload_locked_documents_rels USING btree (content_types_id);

CREATE INDEX payload_locked_documents_rels_customers_id_idx ON public.payload_locked_documents_rels USING btree (customers_id);

CREATE INDEX payload_locked_documents_rels_media_id_idx ON public.payload_locked_documents_rels USING btree (media_id);

CREATE INDEX payload_locked_documents_rels_order_idx ON public.payload_locked_documents_rels USING btree ("order");

CREATE INDEX payload_locked_documents_rels_parent_idx ON public.payload_locked_documents_rels USING btree (parent_id);

CREATE INDEX payload_locked_documents_rels_path_idx ON public.payload_locked_documents_rels USING btree (path);

CREATE INDEX payload_locked_documents_rels_prompts_id_idx ON public.payload_locked_documents_rels USING btree (prompts_id);

CREATE INDEX payload_locked_documents_rels_subjects_id_idx ON public.payload_locked_documents_rels USING btree (subjects_id);

CREATE INDEX payload_locked_documents_rels_tools_id_idx ON public.payload_locked_documents_rels USING btree (tools_id);

CREATE INDEX payload_locked_documents_rels_users_id_idx ON public.payload_locked_documents_rels USING btree (users_id);

CREATE INDEX payload_locked_documents_updated_at_idx ON public.payload_locked_documents USING btree (updated_at);

CREATE INDEX payload_migrations_created_at_idx ON public.payload_migrations USING btree (created_at);

CREATE INDEX payload_migrations_updated_at_idx ON public.payload_migrations USING btree (updated_at);

CREATE INDEX payload_preferences_created_at_idx ON public.payload_preferences USING btree (created_at);

CREATE INDEX payload_preferences_key_idx ON public.payload_preferences USING btree (key);

CREATE INDEX payload_preferences_rels_customers_id_idx ON public.payload_preferences_rels USING btree (customers_id);

CREATE INDEX payload_preferences_rels_order_idx ON public.payload_preferences_rels USING btree ("order");

CREATE INDEX payload_preferences_rels_parent_idx ON public.payload_preferences_rels USING btree (parent_id);

CREATE INDEX payload_preferences_rels_path_idx ON public.payload_preferences_rels USING btree (path);

CREATE INDEX payload_preferences_rels_users_id_idx ON public.payload_preferences_rels USING btree (users_id);

CREATE INDEX payload_preferences_updated_at_idx ON public.payload_preferences USING btree (updated_at);

CREATE INDEX prompts__status_idx ON public.prompts USING btree (_status);

CREATE INDEX prompts_art_style_idx ON public.prompts USING btree (art_style_id);

CREATE INDEX prompts_content_type_idx ON public.prompts USING btree (content_type_id);

CREATE INDEX prompts_cover_image_idx ON public.prompts USING btree (cover_image_id);

CREATE INDEX prompts_created_at_idx ON public.prompts USING btree (created_at);

CREATE INDEX prompts_example_results_image_idx ON public.prompts_example_results USING btree (image_id);

CREATE INDEX prompts_example_results_order_idx ON public.prompts_example_results USING btree (_order);

CREATE INDEX prompts_example_results_parent_id_idx ON public.prompts_example_results USING btree (_parent_id);

CREATE INDEX prompts_faqs_order_idx ON public.prompts_faqs USING btree (_order);

CREATE INDEX prompts_faqs_parent_id_idx ON public.prompts_faqs USING btree (_parent_id);

CREATE INDEX prompts_reference_image_idx ON public.prompts USING btree (reference_image_id);

CREATE INDEX prompts_rels_order_idx ON public.prompts_rels USING btree ("order");

CREATE INDEX prompts_rels_parent_idx ON public.prompts_rels USING btree (parent_id);

CREATE INDEX prompts_rels_path_idx ON public.prompts_rels USING btree (path);

CREATE INDEX prompts_rels_prompts_id_idx ON public.prompts_rels USING btree (prompts_id);

CREATE UNIQUE INDEX prompts_slug_idx ON public.prompts USING btree (slug);

CREATE INDEX prompts_steps_example_result_idx ON public.prompts_steps USING btree (example_result_id);

CREATE INDEX prompts_steps_order_idx ON public.prompts_steps USING btree (_order);

CREATE INDEX prompts_steps_parent_id_idx ON public.prompts_steps USING btree (_parent_id);

CREATE INDEX prompts_subject_idx ON public.prompts USING btree (subject_id);

CREATE INDEX prompts_tools_order_idx ON public.prompts_tools USING btree (_order);

CREATE INDEX prompts_tools_parent_id_idx ON public.prompts_tools USING btree (_parent_id);

CREATE INDEX prompts_tools_tool_idx ON public.prompts_tools USING btree (tool_id);

CREATE INDEX prompts_updated_at_idx ON public.prompts USING btree (updated_at);

CREATE INDEX prompts_verification_verification_verified_by_idx ON public.prompts USING btree (verification_verified_by_id);

CREATE INDEX site_settings_favicon_idx ON public.site_settings USING btree (favicon_id);

CREATE INDEX site_settings_logo_idx ON public.site_settings USING btree (logo_id);

CREATE INDEX subjects_created_at_idx ON public.subjects USING btree (created_at);

CREATE INDEX subjects_icon_idx ON public.subjects USING btree (icon_id);

CREATE UNIQUE INDEX subjects_name_idx ON public.subjects USING btree (name);

CREATE UNIQUE INDEX subjects_slug_idx ON public.subjects USING btree (slug);

CREATE INDEX subjects_updated_at_idx ON public.subjects USING btree (updated_at);

CREATE INDEX tools_created_at_idx ON public.tools USING btree (created_at);

CREATE UNIQUE INDEX tools_name_idx ON public.tools USING btree (name);

CREATE UNIQUE INDEX tools_slug_idx ON public.tools USING btree (slug);

CREATE INDEX tools_updated_at_idx ON public.tools USING btree (updated_at);

CREATE INDEX users_created_at_idx ON public.users USING btree (created_at);

CREATE UNIQUE INDEX users_email_idx ON public.users USING btree (email);

CREATE INDEX users_sessions_order_idx ON public.users_sessions USING btree (_order);

CREATE INDEX users_sessions_parent_id_idx ON public.users_sessions USING btree (_parent_id);

CREATE INDEX users_updated_at_idx ON public.users USING btree (updated_at);

ALTER TABLE ONLY public._prompts_v
    ADD CONSTRAINT _prompts_v_parent_id_prompts_id_fk FOREIGN KEY (parent_id) REFERENCES public.prompts(id) ON DELETE SET NULL;

ALTER TABLE ONLY public._prompts_v_rels
    ADD CONSTRAINT _prompts_v_rels_parent_fk FOREIGN KEY (parent_id) REFERENCES public._prompts_v(id) ON DELETE CASCADE;

ALTER TABLE ONLY public._prompts_v_rels
    ADD CONSTRAINT _prompts_v_rels_prompts_fk FOREIGN KEY (prompts_id) REFERENCES public.prompts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public._prompts_v
    ADD CONSTRAINT _prompts_v_version_art_style_id_art_styles_id_fk FOREIGN KEY (version_art_style_id) REFERENCES public.art_styles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public._prompts_v
    ADD CONSTRAINT _prompts_v_version_content_type_id_content_types_id_fk FOREIGN KEY (version_content_type_id) REFERENCES public.content_types(id) ON DELETE SET NULL;

ALTER TABLE ONLY public._prompts_v
    ADD CONSTRAINT _prompts_v_version_cover_image_id_media_id_fk FOREIGN KEY (version_cover_image_id) REFERENCES public.media(id) ON DELETE SET NULL;

ALTER TABLE ONLY public._prompts_v_version_example_results
    ADD CONSTRAINT _prompts_v_version_example_results_image_id_media_id_fk FOREIGN KEY (image_id) REFERENCES public.media(id) ON DELETE SET NULL;

ALTER TABLE ONLY public._prompts_v_version_example_results
    ADD CONSTRAINT _prompts_v_version_example_results_parent_id_fk FOREIGN KEY (_parent_id) REFERENCES public._prompts_v(id) ON DELETE CASCADE;

ALTER TABLE ONLY public._prompts_v_version_faqs
    ADD CONSTRAINT _prompts_v_version_faqs_parent_id_fk FOREIGN KEY (_parent_id) REFERENCES public._prompts_v(id) ON DELETE CASCADE;

ALTER TABLE ONLY public._prompts_v
    ADD CONSTRAINT _prompts_v_version_reference_image_id_media_id_fk FOREIGN KEY (version_reference_image_id) REFERENCES public.media(id) ON DELETE SET NULL;

ALTER TABLE ONLY public._prompts_v_version_steps
    ADD CONSTRAINT _prompts_v_version_steps_example_result_id_media_id_fk FOREIGN KEY (example_result_id) REFERENCES public.media(id) ON DELETE SET NULL;

ALTER TABLE ONLY public._prompts_v_version_steps
    ADD CONSTRAINT _prompts_v_version_steps_parent_id_fk FOREIGN KEY (_parent_id) REFERENCES public._prompts_v(id) ON DELETE CASCADE;

ALTER TABLE ONLY public._prompts_v
    ADD CONSTRAINT _prompts_v_version_subject_id_subjects_id_fk FOREIGN KEY (version_subject_id) REFERENCES public.subjects(id) ON DELETE SET NULL;

ALTER TABLE ONLY public._prompts_v_version_tools
    ADD CONSTRAINT _prompts_v_version_tools_parent_id_fk FOREIGN KEY (_parent_id) REFERENCES public._prompts_v(id) ON DELETE CASCADE;

ALTER TABLE ONLY public._prompts_v_version_tools
    ADD CONSTRAINT _prompts_v_version_tools_tool_id_tools_id_fk FOREIGN KEY (tool_id) REFERENCES public.tools(id) ON DELETE SET NULL;

ALTER TABLE ONLY public._prompts_v
    ADD CONSTRAINT _prompts_v_version_verification_verified_by_id_users_id_fk FOREIGN KEY (version_verification_verified_by_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.art_styles_word_choice_guide_helps
    ADD CONSTRAINT art_styles_word_choice_guide_helps_parent_id_fk FOREIGN KEY (_parent_id) REFERENCES public.art_styles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.art_styles_word_choice_guide_hurts
    ADD CONSTRAINT art_styles_word_choice_guide_hurts_parent_id_fk FOREIGN KEY (_parent_id) REFERENCES public.art_styles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.customers_rels
    ADD CONSTRAINT customers_rels_parent_fk FOREIGN KEY (parent_id) REFERENCES public.customers(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.customers_rels
    ADD CONSTRAINT customers_rels_prompts_fk FOREIGN KEY (prompts_id) REFERENCES public.prompts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.customers_sessions
    ADD CONSTRAINT customers_sessions_parent_id_fk FOREIGN KEY (_parent_id) REFERENCES public.customers(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.payload_locked_documents_rels
    ADD CONSTRAINT payload_locked_documents_rels_art_styles_fk FOREIGN KEY (art_styles_id) REFERENCES public.art_styles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.payload_locked_documents_rels
    ADD CONSTRAINT payload_locked_documents_rels_content_types_fk FOREIGN KEY (content_types_id) REFERENCES public.content_types(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.payload_locked_documents_rels
    ADD CONSTRAINT payload_locked_documents_rels_customers_fk FOREIGN KEY (customers_id) REFERENCES public.customers(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.payload_locked_documents_rels
    ADD CONSTRAINT payload_locked_documents_rels_media_fk FOREIGN KEY (media_id) REFERENCES public.media(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.payload_locked_documents_rels
    ADD CONSTRAINT payload_locked_documents_rels_parent_fk FOREIGN KEY (parent_id) REFERENCES public.payload_locked_documents(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.payload_locked_documents_rels
    ADD CONSTRAINT payload_locked_documents_rels_prompts_fk FOREIGN KEY (prompts_id) REFERENCES public.prompts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.payload_locked_documents_rels
    ADD CONSTRAINT payload_locked_documents_rels_subjects_fk FOREIGN KEY (subjects_id) REFERENCES public.subjects(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.payload_locked_documents_rels
    ADD CONSTRAINT payload_locked_documents_rels_tools_fk FOREIGN KEY (tools_id) REFERENCES public.tools(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.payload_locked_documents_rels
    ADD CONSTRAINT payload_locked_documents_rels_users_fk FOREIGN KEY (users_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.payload_preferences_rels
    ADD CONSTRAINT payload_preferences_rels_customers_fk FOREIGN KEY (customers_id) REFERENCES public.customers(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.payload_preferences_rels
    ADD CONSTRAINT payload_preferences_rels_parent_fk FOREIGN KEY (parent_id) REFERENCES public.payload_preferences(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.payload_preferences_rels
    ADD CONSTRAINT payload_preferences_rels_users_fk FOREIGN KEY (users_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.prompts
    ADD CONSTRAINT prompts_art_style_id_art_styles_id_fk FOREIGN KEY (art_style_id) REFERENCES public.art_styles(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.prompts
    ADD CONSTRAINT prompts_content_type_id_content_types_id_fk FOREIGN KEY (content_type_id) REFERENCES public.content_types(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.prompts
    ADD CONSTRAINT prompts_cover_image_id_media_id_fk FOREIGN KEY (cover_image_id) REFERENCES public.media(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.prompts_example_results
    ADD CONSTRAINT prompts_example_results_image_id_media_id_fk FOREIGN KEY (image_id) REFERENCES public.media(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.prompts_example_results
    ADD CONSTRAINT prompts_example_results_parent_id_fk FOREIGN KEY (_parent_id) REFERENCES public.prompts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.prompts_faqs
    ADD CONSTRAINT prompts_faqs_parent_id_fk FOREIGN KEY (_parent_id) REFERENCES public.prompts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.prompts
    ADD CONSTRAINT prompts_reference_image_id_media_id_fk FOREIGN KEY (reference_image_id) REFERENCES public.media(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.prompts_rels
    ADD CONSTRAINT prompts_rels_parent_fk FOREIGN KEY (parent_id) REFERENCES public.prompts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.prompts_rels
    ADD CONSTRAINT prompts_rels_prompts_fk FOREIGN KEY (prompts_id) REFERENCES public.prompts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.prompts_steps
    ADD CONSTRAINT prompts_steps_example_result_id_media_id_fk FOREIGN KEY (example_result_id) REFERENCES public.media(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.prompts_steps
    ADD CONSTRAINT prompts_steps_parent_id_fk FOREIGN KEY (_parent_id) REFERENCES public.prompts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.prompts
    ADD CONSTRAINT prompts_subject_id_subjects_id_fk FOREIGN KEY (subject_id) REFERENCES public.subjects(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.prompts_tools
    ADD CONSTRAINT prompts_tools_parent_id_fk FOREIGN KEY (_parent_id) REFERENCES public.prompts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.prompts_tools
    ADD CONSTRAINT prompts_tools_tool_id_tools_id_fk FOREIGN KEY (tool_id) REFERENCES public.tools(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.prompts
    ADD CONSTRAINT prompts_verification_verified_by_id_users_id_fk FOREIGN KEY (verification_verified_by_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.site_settings
    ADD CONSTRAINT site_settings_favicon_id_media_id_fk FOREIGN KEY (favicon_id) REFERENCES public.media(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.site_settings
    ADD CONSTRAINT site_settings_logo_id_media_id_fk FOREIGN KEY (logo_id) REFERENCES public.media(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.subjects
    ADD CONSTRAINT subjects_icon_id_media_id_fk FOREIGN KEY (icon_id) REFERENCES public.media(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.users_sessions
    ADD CONSTRAINT users_sessions_parent_id_fk FOREIGN KEY (_parent_id) REFERENCES public.users(id) ON DELETE CASCADE;

