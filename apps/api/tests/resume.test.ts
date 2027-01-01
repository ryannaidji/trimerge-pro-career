import { eq } from 'drizzle-orm';
import { resumeService } from '../src/modules/resumes/resume.service';
import { cloudinary } from '../src/lib/cloudinary';
import streamifier from 'streamifier';
import { env } from '../src/config/env';
import { db } from '../src/db/client';
import { candidateProfiles, users } from '../src/db/schema';
import { resetTestDatabase, startTestDatabase, stopTestDatabase } from './helpers/db';

jest.mock('../src/lib/cloudinary', () => ({
  cloudinary: {
    uploader: {
      upload_stream: jest.fn(),
    },
  },
}));

jest.mock('streamifier', () => ({
  __esModule: true,
  default: {
    createReadStream: jest.fn(),
  },
}));

beforeAll(startTestDatabase);
afterEach(resetTestDatabase);
afterAll(stopTestDatabase);

async function makeUser(accountType: 'TALENT' | 'EMPLOYER' = 'TALENT') {
  const [u] = await db
    .insert(users)
    .values({ email: `${accountType.toLowerCase()}@example.test`, passwordHash: 'x', accountType, firstName: 'Ann', lastName: 'Lee' })
    .returning();
  return u!;
}

const pdfFile = {
  buffer: Buffer.from('%PDF-1.4 resume content'),
  originalname: 'my resume.pdf',
  mimetype: 'application/pdf',
  size: 123,
} as Express.Multer.File;

describe('Resume service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // This suite covers the Cloudinary driver; the local driver is tested in storage.test.ts
    env.STORAGE_DRIVER = 'cloudinary';

    (cloudinary.uploader.upload_stream as jest.Mock).mockImplementation((_options, callback) => ({
      end: () => callback(null, { secure_url: 'https://res.cloudinary.com/demo/resume.pdf', public_id: 'resume-1', format: 'pdf', bytes: 123 }),
    }));

    (streamifier.createReadStream as jest.Mock).mockReturnValue({
      pipe: (destination: { end: () => void }) => destination.end(),
    });
  });

  it('uploads a resume and upserts the candidate profile resumeUrl', async () => {
    const user = await makeUser();

    const result = await resumeService.upload(user.id, pdfFile);

    expect(result.message).toBe('Resume uploaded successfully.');
    expect(result.resume).toMatchObject({ originalName: 'my-resume.pdf', resumeUrl: 'https://res.cloudinary.com/demo/resume.pdf' });

    const [profile] = await db.select().from(candidateProfiles).where(eq(candidateProfiles.userId, user.id));
    expect(profile).toMatchObject({
      resumeUrl: 'https://res.cloudinary.com/demo/resume.pdf',
      resumePublicId: 'resume-1',
      resumeOriginalName: 'my-resume.pdf',
      resumeExtension: '.pdf',
      resumeSize: 123,
    });
    expect(['SUCCESS', 'FAILED']).toContain(profile!.resumeParsingStatus);
  });

  it('updates the existing profile instead of creating a second one', async () => {
    const user = await makeUser();
    await db.insert(candidateProfiles).values({ userId: user.id, headline: 'Analyst', skills: ['SQL'] });

    await resumeService.upload(user.id, pdfFile);

    const rows = await db.select().from(candidateProfiles).where(eq(candidateProfiles.userId, user.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ headline: 'Analyst', skills: ['SQL'], resumePublicId: 'resume-1' });
  });

  it('rejects non-candidates and unknown users', async () => {
    const employer = await makeUser('EMPLOYER');
    await expect(resumeService.upload(employer.id, pdfFile)).rejects.toMatchObject({ statusCode: 403 });
    await expect(resumeService.upload('not-a-uuid', pdfFile)).rejects.toMatchObject({ statusCode: 404 });
  });
});
