import { formatLastModified } from '../../utils/dateConfig';
import Tag from '../tag/Tag';

import style from './ProjectListCells.module.scss';

/**
 * The name the user manages, with the title the project calls itself under it when they differ
 * Shared by every list of projects, so they read the same
 */
export function ProjectName({ name, title }: { name: string; title?: string }) {
  return (
    <>
      {name}
      {title && title !== name && <span className={style.title}>{title}</span>}
    </>
  );
}

/**
 * When the project was last modified, in words, or that it is the one loaded
 * Render it as the content of the cell which has the dateCell class
 */
export function ProjectModified({ updatedAt, isLoaded }: { updatedAt: string; isLoaded: boolean }) {
  if (isLoaded) {
    return <Tag variant='active'>Loaded</Tag>;
  }
  return (
    <time dateTime={updatedAt} title={new Date(updatedAt).toLocaleString()}>
      {formatLastModified(updatedAt)}
    </time>
  );
}

/** the name wraps, the date keeps to one line */
export const dateCell = style.dateCell;
