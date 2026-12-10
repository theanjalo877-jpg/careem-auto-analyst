"""Scroll-to-zoom 3D growth story mounted in the main document."""
from functools import lru_cache
import json
from pathlib import Path

import streamlit as st

ROOT = Path(__file__).parent


@lru_cache
def story_component():
    def read(name):
        return (ROOT / name).read_text(encoding="utf-8")

    runtime = read("three.min.js")
    runtime = "if (!globalThis.THREE) { void " + runtime[runtime.index("/**"):] + "\n}"
    return st.components.v2.component(
        "atw-growth-story",
        html='<div class="story-host"></div>',
        css=read("growth-story.css"),
        js=runtime + "\n" + read("growth-story.js"),
    )


def render_story(payload, on_enter):
    data = json.loads(json.dumps(payload, allow_nan=False))
    return story_component()(key="growth_story", data=data, on_enter_change=on_enter)
