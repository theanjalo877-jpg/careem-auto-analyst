import storage
from analysis_store import schema, save, retrieve


def test_snapshot_reopens_after_restart(tmp_path, monkeypatch):
    monkeypatch.setattr(storage, "__file__", str(tmp_path / "storage.py"))
    monkeypatch.setattr(storage, "database_url", lambda: "postgres://user@127.0.0.1:1/db")
    db = storage.connect(schema, "test.db")
    assert db.dialect.name == "sqlite"
    snapshot = dict(source="demo", kpis={"cac": 40}, cohorts=[["2025-04", [0.5]]],
                    predictions=[{"customer_id": "C1", "retention_score": 0.8}])
    code = save(db, snapshot)
    db.dispose()
    monkeypatch.setattr(storage, "database_url", lambda: "")
    db = storage.connect(schema, "test.db")
    assert retrieve(db, code) == snapshot
    assert retrieve(db, "wrong") is None
