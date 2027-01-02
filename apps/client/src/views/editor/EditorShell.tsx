import ConnectionIndicator from '../../common/components/connection-indicator/ConnectionIndicator';
import LoaderDots from '../common/loader/LoaderDots';

import overviewStyles from '../../features/overview/EditorOverview.module.scss';
import editorStyles from './Editor.module.scss';
import styles from './EditorShell.module.scss';
import frameStyles from './ProtectedEditor.module.scss';

/**
 * The frame of the editor, which is on screen while its code loads and renders.
 * It has only what is in the same place in every mode, so nothing moves when the editor takes over
 */
export default function EditorShell() {
  return (
    <div className={frameStyles.mainContainer} role='status' aria-label='Loading editor' data-testid='editor-shell'>
      <ConnectionIndicator />
      <div className={overviewStyles.overview} />
      <div className={editorStyles.panels}>
        <div className={editorStyles.left} />
        <div className={styles.content}>
          <LoaderDots />
        </div>
      </div>
    </div>
  );
}
