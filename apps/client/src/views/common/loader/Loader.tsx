import LoaderDots from './LoaderDots';

import style from './Loader.module.scss';

export default function Loader() {
  return (
    <div className={style.loader} role='status' aria-label='Loading Ontime'>
      <LoaderDots />
    </div>
  );
}
