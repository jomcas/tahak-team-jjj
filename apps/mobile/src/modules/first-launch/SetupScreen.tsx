import { useEffect, useState } from 'react';
import { isSetupComplete, markSetupComplete } from './setupFlag';
import { launchLinkHandled } from './resetLink';
import { FirstHike } from './FirstHike';
import type { LaunchGateProps } from '../types';

export function SetupScreen({ onDone }: LaunchGateProps) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    let live = true;
    void launchLinkHandled.then(isSetupComplete).then((done) => {
      if (live) {
        if (done) onDone();
        else setShow(true);
      }
    });
    return () => {
      live = false;
    };
  }, [onDone]);
  return show ? (
    <FirstHike
      onClose={(tab) => {
        void markSetupComplete().then(() => onDone({ tab }));
      }}
    />
  ) : null;
}
