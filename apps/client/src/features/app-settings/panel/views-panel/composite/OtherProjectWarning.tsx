import Info from '../../../../../common/components/info/Info';

/**
 * Shown in an editor which was left with unsaved changes when another project was loaded
 */
export default function OtherProjectWarning() {
  return (
    <Info type='warning'>
      Another project was loaded, so these changes cannot be saved here. Copy them before you close.
    </Info>
  );
}
