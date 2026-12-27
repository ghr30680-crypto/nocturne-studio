import React from 'react';

interface AvatarProps {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const GRADIENTS = [
  'linear-gradient(135deg, #6d466b 0%, #b4656f 100%)',
  'linear-gradient(135deg, #3c4f76 0%, #6d597a 100%)',
  'linear-gradient(135deg, #5c3d46 0%, #c08469 100%)',
  'linear-gradient(135deg, #354f52 0%, #52796f 100%)',
  'linear-gradient(135deg, #4a3f5c 0%, #8f5c7b 100%)',
];

function hashName(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = (h * 31 + name.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export const Avatar: React.FC<AvatarProps> = ({ src, name, size = 'md', className = '' }) => {
  const initial = (name || '?').trim().charAt(0).toUpperCase();
  const bg = GRADIENTS[hashName(name || 'X') % GRADIENTS.length];

  if (src) {
    return (
      <div className={`avatar avatar-${size} ${className}`}>
        <img src={src} alt={name} />
      </div>
    );
  }

  return (
    <div className={`avatar avatar-${size} avatar-fallback ${className}`} style={{ background: bg }}>
      <span>{initial}</span>
    </div>
  );
};
