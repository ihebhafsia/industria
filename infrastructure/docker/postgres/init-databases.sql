SELECT 'CREATE DATABASE industria_test OWNER industria'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'industria_test')\gexec
