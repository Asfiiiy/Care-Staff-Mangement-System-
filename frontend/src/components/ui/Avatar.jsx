import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { mediaUrl, userInitials } from '../../utils/media';

/**
 * Profile avatar with fallback to initials when the image fails to load.
 */
export default function Avatar({
  name,
  profilePicture,
  className,
  textClassName = 'text-xs font-semibold text-indigo-600',
  fallbackClassName = 'bg-indigo-100',
}) {
  const src = mediaUrl(profilePicture);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [profilePicture]);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt=""
        className={clsx('object-cover', className)}
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <div
      className={clsx(
        'flex items-center justify-center',
        fallbackClassName,
        className
      )}
    >
      <span className={textClassName}>{userInitials(name)}</span>
    </div>
  );
}
