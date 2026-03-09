import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import app from '../app';
import { Participant } from '../models';

let mongoServer: MongoMemoryServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

afterEach(async () => {
  await Participant.deleteMany({});
});

describe('POST /api/auth/register', () => {
  const validUser = {
    email: 'mfg@pharma.com',
    password: 'Secure#Pass123',
    role: 'MANUFACTURER',
    organizationName: 'PharmaCorp',
    licenseNumber: 'LIC-001',
  };

  it('should register a new participant and return a token', async () => {
    const res = await request(app).post('/api/auth/register').send(validUser);

    expect(res.status).toBe(201);
    expect(res.body.token).toBeDefined();
    expect(res.body.participant.email).toBe(validUser.email);
    expect(res.body.participant.role).toBe('MANUFACTURER');
  });

  it('should reject duplicate email', async () => {
    await request(app).post('/api/auth/register').send(validUser);
    const res = await request(app).post('/api/auth/register').send(validUser);

    expect(res.status).toBe(409);
    expect(res.body.error).toContain('failed');
  });

  it('should reject invalid role', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...validUser, role: 'INVALID_ROLE' });

    expect(res.status).toBe(400);
  });

  it('should reject short password', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...validUser, password: '123' });

    expect(res.status).toBe(400);
  });

  it('should reject password without special character', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...validUser, password: 'SecurePass123' });

    expect(res.status).toBe(400);
  });

  it('should reject password without uppercase', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...validUser, password: 'secure#pass123' });

    expect(res.status).toBe(400);
  });
});

describe('POST /api/auth/login', () => {
  const validUser = {
    email: 'log@pharma.com',
    password: 'Secure#Pass123',
    role: 'LOGISTICS',
    organizationName: 'LogiCorp',
    licenseNumber: 'LIC-002',
  };

  beforeEach(async () => {
    await request(app).post('/api/auth/register').send(validUser);
  });

  it('should login with correct credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: validUser.email, password: validUser.password });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
    expect(res.body.participant.role).toBe('LOGISTICS');
  });

  it('should reject wrong password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: validUser.email, password: 'wrong' });

    expect(res.status).toBe(401);
  });

  it('should reject non-existent email', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@test.com', password: 'whatever' });

    expect(res.status).toBe(401);
  });
});

describe('Auth Middleware', () => {
  it('should reject requests without token', async () => {
    const res = await request(app).post('/api/medicine/init').send({});
    expect(res.status).toBe(401); // Auth middleware rejects
  });

  it('health endpoint works without auth', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});
