"""Persistent canvas bridge. Streamlit sends data to the mounted renderer by key."""
from functools import lru_cache
import json
from pathlib import Path

import streamlit as st

ROOT = Path(__file__).parent


@lru_cache
def stage_component():
    def read(name):
        return (ROOT / name).read_text(encoding="utf-8")

    runtime = read("three.min.js")
    runtime = "if (!globalThis.THREE) { void " + runtime[runtime.index("/**"):] + "\n}"
    return st.components.v2.component(
        "atw-intelligence-stage",
        html='<div class="stage-host"></div>',
        css=read("bi-stage.css"),
        js=runtime + "\n" + read("monogram-paths.js") + "\n" + read("bi-stage.js"),
    )


def render_stage(mode, payload, height):
    data = json.loads(json.dumps({"mode": mode, "payload": payload, "height": height}, allow_nan=False))
    stage_component()(key=f"decision_{mode}", data=data)
