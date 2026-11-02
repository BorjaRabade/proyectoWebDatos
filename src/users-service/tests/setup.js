// Variables de entorno mínimas para cargar la configuración en los tests
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.INTERNAL_API_KEY = process.env.INTERNAL_API_KEY || 'test-internal-key';
process.env.PUBLIC_URL = 'http://localhost:3000';
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgres://invalid:invalid@127.0.0.1:1/none';
