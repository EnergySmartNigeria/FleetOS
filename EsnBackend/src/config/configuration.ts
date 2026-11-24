export default () => ({
  port: parseInt(process.env.PORT, 10) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',

  jwt: {
    secret: process.env.JWT_SECRET || 'default-secret-change-in-production',
    expiresIn: process.env.JWT_EXPIRATION || '24h',
  },

  database: {
    type: 'postgres',
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT, 10) || 5432,
    username: process.env.DB_USERNAME || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    database: process.env.DB_DATABASE || 'esn_backend',
    synchronize: process.env.DB_SYNCHRONIZE === 'true',
    logging: process.env.DB_LOGGING === 'true',
  },

  supabase: {
    url: process.env.SUPABASE_URL,
    anonKey: process.env.SUPABASE_ANON_KEY,
  },

  redis: {
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
  },

  onafriq: {
    apiUrl: process.env.ONAFRIQ_API_URL || 'https://cards-sbx.onafriqservices.com/rest',
    tokenUrl: process.env.ONAFRIQ_TOKEN_URL || 'https://cards-sbx.onafriqservices.com/idp/connect/token',
    clientId: process.env.ONAFRIQ_CLIENT_ID,
    clientSecret: process.env.ONAFRIQ_CLIENT_SECRET,
    programId: process.env.ONAFRIQ_PROGRAM_ID,
    subCompany: process.env.ONAFRIQ_SUB_COMPANY,
  },

  jimi: {
    appKey: process.env.JIMI_APP_KEY,
    appSecret: process.env.JIMI_APP_SECRET,
    userId: process.env.JIMI_USER_ID,
    userPwdMd5: process.env.JIMI_USER_PWD_MD5,
    baseUrl: process.env.JIMI_BASE_URL,
  },

  api: {
    version: process.env.API_VERSION || 'v1',
  },
});
