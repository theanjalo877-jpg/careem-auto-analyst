# Careem Auto-Analyst

Run `streamlit run app.py`. Set `DATABASE_URL` in Streamlit Secrets or the environment for durable PostgreSQL storage. Startup creates `ca_analysis_runs`. If unavailable, the app uses local `careem.db`. Cloud restarts may discard local data. Local runs do not synchronise to PostgreSQL.

Under Model outputs, choose Save or reopen an analysis. The private code retrieves a saved snapshot, so treat it as a password. Only its hash is stored. The snapshot contains aggregate channel and cohort results and synthetic predictions. The upload itself stays out of the database.
