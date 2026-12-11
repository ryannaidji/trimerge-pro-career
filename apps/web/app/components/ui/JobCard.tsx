import { MapPin, Briefcase } from 'lucide-react';
import { departmentLabel } from '@/app/util/departments';

// Job card in the job lists (TriMerge brand, see docs/brand-redesign.md): sector monogram,
// title, sector and location, "New" and "Top match" badges.
// Author: Ryan Naidji

interface JobCardProps {
  id: string | number;
  title: string;
  department: string;
  location: string;
  isNew: boolean;
  description: string;
  onClick: () => void;
  fullWidth?: boolean;
  matchScore?: number;
  isTopMatch?: boolean;
}

// Two-letter monogram from the sector name, e.g. "Technology & Digital Solutions" -> "TD"
function monogram(label: string) {
  const words = label.split(/[^A-Za-z]+/).filter((w) => w.length > 2 || /^[A-Z]/.test(w));
  return (words.slice(0, 2).map((w) => w[0]).join('') || label.slice(0, 2)).toUpperCase();
}

export function JobCard({ title, department, location, isNew, onClick, fullWidth, matchScore, isTopMatch }: JobCardProps) {
  const sector = departmentLabel(department);
  return (
    <div
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
      tabIndex={0}
      className={`jb-card${isTopMatch ? ' jb-card--top' : ''}`}
      style={fullWidth ? undefined : { maxWidth: 1120 }}
    >
      <span className="jb-mono" aria-hidden="true">{monogram(sector)}</span>
      <div className="jb-body">
        {(isNew || (typeof matchScore === 'number' && isTopMatch)) && (
          <div className="jb-top">
            {typeof matchScore === 'number' && isTopMatch && <span className="jb-badge jb-badge--match">Top match · {matchScore}%</span>}
            {isNew && <span className="jb-badge jb-badge--new">New</span>}
          </div>
        )}
        <h3 className="jb-title">{title}</h3>
        <div className="jb-meta">
          <span>
            <Briefcase size={15} aria-hidden="true" />
            {sector}
          </span>
          <span>
            <MapPin size={15} aria-hidden="true" />
            {location}
          </span>
        </div>
      </div>
    </div>
  );
}
