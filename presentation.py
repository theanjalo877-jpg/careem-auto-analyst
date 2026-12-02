"""Obsidian presentation primitives shared by the current and original views."""
from html import escape
from pathlib import Path
import re

import streamlit as st


def inject_styles():
    st.markdown(f"<style>{Path(__file__).with_name('presentation.css').read_text(encoding='utf-8')}</style>",
                unsafe_allow_html=True)


def heading(text, level=2, eyebrow=None):
    offset = 0
    words = []
    for token in re.split(r"(\s+)", text):
        if not token or token.isspace():
            words.append(token)
            continue
        entries = []
        for glyph in token:
            entries.append(f'<span class="char" style="--i:{offset}">{escape(glyph)}</span>')
            offset += 1
        words.append(f'<span class="title-word" aria-hidden="true">{"".join(entries)}</span>')
    kicker = f'<p class="slide-kicker">{escape(eyebrow)}</p>' if eyebrow else ""
    st.markdown(f'{kicker}<h{level} class="screen-title"><span class="title-label">{escape(text)}</span>{"".join(words)}</h{level}>',
                unsafe_allow_html=True)


def render_table(data):
    table = data.to_html(index=False, escape=True, border=0, na_rep="—", float_format=lambda number: f"{number:,.2f}")
    st.markdown(f'<div class="obsidian-table" tabindex="0" role="region" aria-label="Data table">{table}</div>',
                unsafe_allow_html=True)
