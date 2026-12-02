"""Self-contained visual stages with a local Three.js runtime."""
from functools import lru_cache
import json
from pathlib import Path

import streamlit as st
import streamlit.components.v1 as components

ROOT = Path(__file__).parent


@lru_cache
def source(name):
    return (ROOT / name).read_text(encoding="utf-8")


def render_stage(mode, payload, height):
    initial = [] if mode == "counters" else {"rows": []} if mode == "bars" else {}
    previous = st.session_state.get(f"previous_stage_{mode}", initial)
    st.session_state[f"previous_stage_{mode}"] = payload
    encoded = json.dumps(dict(mode=mode, payload=payload, previous=previous), allow_nan=False).replace("<", "\\u003c")
    runtime = f"<script>{source('three.min.js')}</script>" if mode != "counters" else ""
    components.html(f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
    <title>ATW. {mode}</title><style>{source('bi-stage.css')}</style></head>
    <body><main id="stage" class="{mode}"></main><script type="application/json" id="state">{encoded}</script>
    {runtime}<script>{source('bi-stage.js')}</script></body></html>""", height=height)
