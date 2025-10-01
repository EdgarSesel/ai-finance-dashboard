import sys
import os
from logging.config import fileConfig

from sqlalchemy import engine_from_config, create_engine
from sqlalchemy import pool

from alembic import context

# this is the Alembic Config object, which provides
# access to the values within the .ini file in use.
config = context.config

# Interpret the config file for Python logging.
fileConfig(config.config_file_name)

# add app to sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from app.db import Base, DATABASE_URL  # noqa

target_metadata = Base.metadata


def run_migrations_offline():
    url = DATABASE_URL
    context.configure(url=url, target_metadata=target_metadata, literal_binds=True)
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online():
    # Prefer sqlalchemy.url from alembic.ini, fall back to app DATABASE_URL
    url = config.get_main_option('sqlalchemy.url')
    if not url:
        try:
            from app.db import DATABASE_URL as app_db_url
            url = app_db_url
        except Exception:
            url = None

    if url:
        connectable = create_engine(url, poolclass=pool.NullPool)
    else:
        # Last-resort to use engine_from_config if present
        connectable = engine_from_config(
            config.get_section(config.config_ini_section),
            prefix='sqlalchemy.',
            poolclass=pool.NullPool,
        )

    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
