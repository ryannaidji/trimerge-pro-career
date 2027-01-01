import path from 'path';
import { AppError } from '../../utils/app-error';
import { findUserById } from '../users/user.queries';
import { upsertCandidateProfile } from '../candidates/candidate.service';
import { storeFile, StoredFile } from '../../lib/storage';
import { extractResumeText } from './resume-parser.service';
import { extractProfileSuggestions } from './resume-profile-extractor';

function sanitizeOriginalName(filename: string) {
  return filename
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9.\-_]/g, '');
}

export const resumeService = {
  async upload(userId: string, file: Express.Multer.File) {
    const user = await findUserById(userId);

    if (!user) {
      throw new AppError('User not found', 404);
    }

    if (user.accountType !== 'TALENT') {
      throw new AppError('Forbidden', 403);
    }

    if (!file) {
      throw new AppError('Resume file is required', 400);
    }

    if (!file.buffer || file.buffer.length === 0) {
      throw new AppError('Uploaded file is empty or invalid', 400);
    }

    const originalName = sanitizeOriginalName(file.originalname);
    const extension = path.extname(file.originalname).toLowerCase();

    let uploadedFile: StoredFile;

    try {
      uploadedFile = await storeFile(file, 'resumes');
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError('Failed to upload resume to cloud storage', 500);
    }

    let resumeText = '';
    let resumeParsingStatus: 'SUCCESS' | 'FAILED' = 'FAILED';
    let resumeParsingError: string | undefined;

    try {
      resumeText = await extractResumeText(file);
      resumeParsingStatus = 'SUCCESS';
    } catch (error) {
      resumeParsingStatus = 'FAILED';

      if (error instanceof Error) {
        resumeParsingError = error.message;
      } else {
        resumeParsingError = 'Resume text extraction failed';
      }
    }

    // On a failed extraction the previous resume text is kept, as before (undefined = unchanged)
    await upsertCandidateProfile(user.id, {
      resumeUrl: uploadedFile.secure_url,
      resumePublicId: uploadedFile.public_id,
      resumeOriginalName: originalName,
      resumeMimeType: file.mimetype,
      resumeSize: file.size,
      resumeExtension: extension,
      resumeUploadedAt: new Date(),

      resumeText: resumeParsingStatus === 'SUCCESS' ? resumeText : undefined,
      resumeTextExtractedAt: resumeParsingStatus === 'SUCCESS' ? new Date() : undefined,
      resumeParsingStatus,
      // Cleared after a successful extraction
      resumeParsingError: resumeParsingStatus === 'FAILED' ? resumeParsingError : null,
    });

    return {
      message: 'Resume uploaded successfully.',
      resume: {
        originalName,
        mimeType: file.mimetype,
        size: file.size,
        resumeUrl: uploadedFile.secure_url,
        publicId: uploadedFile.public_id,
        extension,
        format: uploadedFile.format,
        parsingStatus: resumeParsingStatus,
        textLength: resumeParsingStatus === 'SUCCESS' ? resumeText.length : 0,
        parsingError: resumeParsingStatus === 'FAILED' ? resumeParsingError : undefined,
      },
      // Pre-fill for the onboarding wizard, so the file is not sent a second time to /parse
      suggestions: resumeParsingStatus === 'SUCCESS' ? extractProfileSuggestions(resumeText) : null,
    };
  },
};
