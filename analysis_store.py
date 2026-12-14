"""Explicitly saved snapshots, accessible only with the private retrieval code."""
import hashlib
import json
import secrets

import streamlit as st
from sqlalchemy import event, JSON, Column, DateTime, MetaData, String, Table, func, select
from sqlalchemy.exc import SQLAlchemyError

from storage import connect

schema = MetaData()


@event.listens_for(schema, "after_create")
def protect_new_tables(metadata, connection, tables, **kwargs):
    # Supabase can expose public-schema tables via its Data API. Only the
    # server-side table owner should have access by default.
    if connection.dialect.name == "postgresql":
        for table in tables:
            connection.exec_driver_sql(f'ALTER TABLE "{table.name}" ENABLE ROW LEVEL SECURITY')



runs = Table("ca_analysis_runs", schema,
             Column("code_hash", String(64), primary_key=True),
             Column("created_at", DateTime(timezone=True), server_default=func.now()),
             Column("source", String(16), nullable=False),
             Column("kpis", JSON, nullable=False),
             Column("cohorts", JSON, nullable=False),
             Column("predictions", JSON, nullable=False))


@st.cache_resource(show_spinner=False)
def init_db():
    return connect(schema, "careem.db")


def digest(code):
    return hashlib.sha256(code.encode()).hexdigest()


def save(engine, snapshot):
    code = secrets.token_urlsafe(32)
    with engine.begin() as conn:
        conn.execute(runs.insert().values(code_hash=digest(code), **snapshot))
    return code


def retrieve(engine, code):
    with engine.connect() as conn:
        row = conn.execute(select(runs).where(runs.c.code_hash == digest(code))).mappings().first()
    return {key: row[key] for key in ("source", "kpis", "cohorts", "predictions")} if row else None


def snapshot_panel(payload, scored, use_upload):
    with st.expander("Save or reopen an analysis"):
        engine = init_db()
        st.caption("Saves aggregate KPIs and cohorts plus synthetic retention scores. Keep your retrieval code private.")
        if engine is None or engine.dialect.name == "sqlite":
            st.caption("Local storage only. Cloud restarts may remove saved runs.")
        if st.button("Save analysis"):
            snapshot = dict(source="upload" if use_upload else "demo",
                            kpis={k: payload[k] for k in ("cac", "cltv", "ltv_cac", "retention_rate", "channels")},
                            cohorts=payload["cohorts"],
                            predictions=json.loads(scored.to_json(orient="records")))
            snapshot = json.loads(json.dumps(snapshot, default=lambda v: v.item()))
            try:
                if engine is None:
                    raise SQLAlchemyError()
                st.session_state["last_code"] = save(engine, snapshot)
            except SQLAlchemyError:
                st.warning("Storage unavailable. Download the snapshot to keep it.")
                st.download_button("Download snapshot", json.dumps(snapshot), "analysis.json")
        if st.session_state.get("last_code"):
            st.code(st.session_state["last_code"])
        code = st.text_input("Private retrieval code", type="password", max_chars=64)
        if st.button("Open saved run", disabled=not code or engine is None):
            try:
                data = retrieve(engine, code.strip())
            except SQLAlchemyError:
                st.warning("Storage unavailable. Please try again later.")
                return
            if not data:
                st.warning("No saved run found for this code.")
                return
            st.write("Saved KPIs", data["kpis"])
            st.write("Cohorts", data["cohorts"])
            st.dataframe(data["predictions"])
            st.download_button("Download saved run", json.dumps(data), "analysis.json")
