import path from 'path';
import { AppError } from '../../utils/app-error';
import { eq } from 'drizzle-orm';
import { db } from '../../db/client';
import { employerProfiles } from '../../db/schema';
import { findUserById } from '../users/user.queries';
import { storeFile, StoredFile } from '../../lib/storage';

function sanitizeOriginalName(filename: string) {
  return filename
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9.\-_]/g, '');
}

export const settingsLogoService = {
  async uploadCompanyLogo(userId: string, file: Express.Multer.File) {
    const user = await findUserById(userId);

    if (!user) {
      throw new AppError('User not found', 404);
    }

    if (user.accountType !== 'EMPLOYER') {
      throw new AppError('Forbidden', 403);
    }

    if (!file) {
      throw new AppError('Company logo file is required', 400);
    }

    if (!file.buffer || file.buffer.length === 0) {
      throw new AppError('Uploaded file is empty or invalid', 400);
    }

    const [profile] = await db
      .select({ id: employerProfiles.id })
      .from(employerProfiles)
      .where(eq(employerProfiles.userId, user.id))
      .limit(1);

    if (!profile) {
      throw new AppError('Employer profile not found', 404);
    }

    let uploadedFile: StoredFile;

    try {
      uploadedFile = await storeFile(file, 'company-logos');
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError('Failed to upload company logo to cloud storage', 500);
    }

    await db.update(employerProfiles).set({ logoUrl: uploadedFile.secure_url }).where(eq(employerProfiles.id, profile.id));

    return {
      message: 'Company logo uploaded successfully.',
      logo: {
        originalName: sanitizeOriginalName(file.originalname),
        mimeType: file.mimetype,
        size: file.size,
        logoUrl: uploadedFile.secure_url,
        publicId: uploadedFile.public_id,
        extension: path.extname(file.originalname).toLowerCase(),
        format: uploadedFile.format,
      },
    };
  },
};