/**
 * The app patches react-native-screens 4.16.0 (see patches/): on iOS 26 the header
 * back button was turned off when a swipe back started and stayed off if the swipe
 * was let go early. These checks fail if the patch stops being applied, for example
 * after an upgrade or an install that skipped postinstall.
 */
import fs from 'fs';
import path from 'path';

const root = path.join(__dirname, '..');
const screensDir = path.join(root, 'node_modules/react-native-screens');
const screensVersion: string = require(path.join(screensDir, 'package.json')).version;

describe('react-native-screens back button patch', () => {
  it('runs patch-package after install', () => {
    const pkg = require(path.join(root, 'package.json'));
    expect(pkg.scripts.postinstall).toBe('patch-package');
  });

  it('has a patch for the installed version', () => {
    // When react-native-screens is upgraded, check whether the new version still turns
    // the back button off in navigationBar:shouldPopItem:, then move or drop the patch.
    expect(fs.existsSync(path.join(root, `patches/react-native-screens+${screensVersion}.patch`))).toBe(true);
  });

  it('turns the back button back on after a cancelled pop', () => {
    const source = fs.readFileSync(path.join(screensDir, 'ios/RNSScreenStack.mm'), 'utf8');
    const shouldPop = source.slice(source.indexOf('shouldPopItem:'), source.indexOf('didPopItem:'));
    expect(shouldPop).toContain('animateAlongsideTransition:nil');
    expect(shouldPop).toContain('weakButton.userInteractionEnabled = true');

    const didShow = source.slice(source.indexOf('didShowViewController:(UIViewController *)viewController'));
    expect(didShow.slice(0, 1500)).toContain('rnscreens_findBackButtonWrapperView');
  });
});
