import pose from '../assets/photos/pose.webp';
import poseThumb from '../assets/photos/pose-thumb.webp';

export interface Photo { src: string; thumb: string; alt: string }

const POSE: Photo = { src: pose, thumb: poseThumb, alt: 'Arnold Schwarzenegger in a front double biceps pose, 1974' };

/** Header photo for a workout. Credits: src/assets/photos/CREDITS.md */
export function photoFor(_title: string): Photo {
  return POSE;
}
