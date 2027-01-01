// Browse jobs filters: distance, pay, experience level, date posted, and the City / State lookup.
// Author: Ryan Naidji
import request from 'supertest';
import { eq, sql } from 'drizzle-orm';
import app from '../src/app';
import { db } from '../src/db/client';
import { jobs, users } from '../src/db/schema';
import { milesBetween, parsePlace, suggest } from '../src/modules/locations/geo';
import { backfillJobCoordinates, geoColumns } from '../src/modules/jobs/job.service';
import { resetTestDatabase, startTestDatabase, stopTestDatabase } from './helpers/db';

beforeAll(startTestDatabase);
afterEach(resetTestDatabase);
afterAll(stopTestDatabase);

describe('geo lookup', () => {
  it('reads the location formats used on the site', () => {
    expect(parsePlace('Austin, TX')).toMatchObject({ city: 'Austin', state: 'TX' });
    expect(parsePlace('Austin, Texas, United States')).toMatchObject({ city: 'Austin', state: 'TX' });
    expect(parsePlace('Austin, TX 78701')).toMatchObject({ city: 'Austin', state: 'TX' });
    expect(parsePlace('St. Petersburg, FL')).toMatchObject({ state: 'FL' });
    expect(parsePlace('St. Petersburg, FL')?.lat).toBeDefined();
    expect(parsePlace('Texas')).toEqual({ state: 'TX' });
    expect(parsePlace('Lyon, France')).toBeNull();
    expect(parsePlace('')).toBeNull();
  });

  it('suggests states and the biggest cities first', () => {
    const labels = suggest('mia').map((s) => s.label);
    expect(labels[0]).toBe('Miami, FL');
    expect(suggest('tex')[0]).toEqual({ label: 'Texas', type: 'state', state: 'TX' });
    expect(suggest('austin, t').map((s) => s.label)).toContain('Austin, TX');
    expect(suggest('')).toEqual([]);
  });

  it('measures distances in miles', () => {
    const miami = parsePlace('Miami, FL')!;
    const ftl = parsePlace('Fort Lauderdale, FL')!;
    const d = milesBetween({ lat: miami.lat!, lng: miami.lng! }, { lat: ftl.lat!, lng: ftl.lng! });
    expect(d).toBeGreaterThan(20);
    expect(d).toBeLessThan(30);
  });
});

async function employer() {
  const [u] = await db.insert(users).values({ email: 'hr@trimerge.test', passwordHash: 'x', firstName: 'Hr', lastName: 'Team', accountType: 'EMPLOYER', status: 'ACTIVE', isVerified: true }).returning();
  return u!.id;
}

async function addJob(employerId: string, values: Partial<typeof jobs.$inferInsert>) {
  const [j] = await db.insert(jobs).values({
    employerId, title: 'Job', description: 'Work', employmentType: 'FULL_TIME', department: 'OPERATIONS', status: 'OPEN',
    ...values, ...geoColumns(values.location),
  }).returning();
  return j!;
}

const titles = async (query: string) => {
  const res = await request(app).get(`/api/v1/public/jobs?limit=50&${query}`);
  expect(res.status).toBe(200);
  return (res.body.jobs as { title: string }[]).map((j) => j.title).sort();
};

describe('GET /api/v1/public/jobs filters', () => {
  it('filters by distance around a city, by state and by remote', async () => {
    const id = await employer();
    await addJob(id, { title: 'Miami', location: 'Miami, Florida, United States' });
    await addJob(id, { title: 'Fort Lauderdale', location: 'Fort Lauderdale, FL' });
    await addJob(id, { title: 'Orlando', location: 'Orlando, FL' });
    await addJob(id, { title: 'Austin', location: 'Austin, TX' });
    await addJob(id, { title: 'Remote', location: 'Remote', locationType: 'REMOTE' });

    expect(await titles('location=Miami%2C%20FL&radius=0')).toEqual(['Miami']);
    expect(await titles('location=Miami%2C%20FL&radius=35')).toEqual(['Fort Lauderdale', 'Miami']);
    expect(await titles('location=Miami%2C%20FL')).toEqual(['Fort Lauderdale', 'Miami']); // 25 miles by default
    expect(await titles('location=Miami%2C%20FL&radius=200')).toEqual(['Fort Lauderdale', 'Miami']); // Orlando is ~205 miles away
    expect(await titles('location=Orlando%2C%20FL&radius=100')).toEqual(['Orlando']);
    expect(await titles('location=Florida')).toEqual(['Fort Lauderdale', 'Miami', 'Orlando']);
    expect(await titles('location=remote')).toEqual(['Remote']);
  });

  it('filters by yearly pay, experience level and date posted', async () => {
    const id = await employer();
    await addJob(id, { title: 'Hourly 40', salaryMin: 35, salaryMax: 40, payRate: 'HOUR', experienceLevel: 'MID' }); // 83,200 a year
    await addJob(id, { title: 'Yearly 60k', salaryMin: 50000, salaryMax: 60000, payRate: 'YEAR', experienceLevel: 'ENTRY' });
    await addJob(id, { title: 'No pay' });
    const old = await addJob(id, { title: 'Old', experienceLevel: 'SENIOR' });
    await db.update(jobs).set({ createdAt: sql`now() - interval '10 days'` }).where(eq(jobs.id, old.id));

    expect(await titles('payMin=75000')).toEqual(['Hourly 40']);
    expect(await titles('payMin=50000')).toEqual(['Hourly 40', 'Yearly 60k']);
    expect(await titles('experienceLevel=ENTRY')).toEqual(['Yearly 60k']);
    expect(await titles('postedWithin=7')).toEqual(['Hourly 40', 'No pay', 'Yearly 60k']);
    expect(await titles('postedWithin=14')).toHaveLength(4);
  });

  it('rejects bad filter values', async () => {
    expect((await request(app).get('/api/v1/public/jobs?radius=-5')).status).toBe(400);
    expect((await request(app).get('/api/v1/public/jobs?experienceLevel=GURU')).status).toBe(400);
  });
});

describe('job coordinates', () => {
  it('are set when a job is saved and filled in for older jobs', async () => {
    const id = await employer();
    const [legacy] = await db.insert(jobs).values({ employerId: id, title: 'Legacy', description: 'x', employmentType: 'FULL_TIME', department: 'OPERATIONS', location: 'Tampa, FL' }).returning();
    expect(legacy!.latitude).toBeNull();
    expect(await backfillJobCoordinates()).toBe(1);
    const [after] = await db.select().from(jobs).where(eq(jobs.id, legacy!.id));
    expect(after!.locationState).toBe('FL');
    expect(after!.latitude).not.toBeNull();
  });
});

describe('GET /api/v1/public/locations', () => {
  it('returns suggestions', async () => {
    const res = await request(app).get('/api/v1/public/locations?q=orla');
    expect(res.status).toBe(200);
    expect(res.body.suggestions[0]).toMatchObject({ label: 'Orlando, FL', type: 'city', city: 'Orlando', state: 'FL' });
  });
});

describe('sorting and "Your location"', () => {
  const ordered = async (query: string) =>
    ((await request(app).get(`/api/v1/public/jobs?limit=50&${query}`)).body.jobs as { title: string }[]).map((j) => j.title);

  it('sorts by relevance (title match, then distance) or by date', async () => {
    const id = await employer();
    const older = await addJob(id, { title: 'Data Analyst', location: 'Fort Lauderdale, FL' });
    await db.update(jobs).set({ createdAt: sql`now() - interval '5 days'` }).where(eq(jobs.id, older.id));
    await addJob(id, { title: 'Program Manager', description: 'Works with the data analyst team', location: 'Miami, FL' });
    await addJob(id, { title: 'Data Engineer', location: 'Miami, FL' });

    expect(await ordered('search=data')).toEqual(['Data Engineer', 'Data Analyst', 'Program Manager']);
    expect(await ordered('search=data&sort=date')).toEqual(['Data Engineer', 'Program Manager', 'Data Analyst']);
    expect(await ordered('location=Fort%20Lauderdale%2C%20FL&radius=50')).toEqual(['Data Analyst', 'Data Engineer', 'Program Manager']);
    expect((await request(app).get('/api/v1/public/jobs?sort=best')).status).toBe(400);
  });

  it('finds the city closest to browser coordinates', async () => {
    const res = await request(app).get('/api/v1/public/locations/nearest?lat=25.7743&lng=-80.1937');
    expect(res.status).toBe(200);
    expect(res.body.location).toMatchObject({ label: 'Miami, FL' });
    expect((await request(app).get('/api/v1/public/locations/nearest?lat=0&lng=0')).body.location).toBeNull();
    expect((await request(app).get('/api/v1/public/locations/nearest?lat=abc&lng=1')).status).toBe(400);
  });
});
