import { useRef, useState } from 'react';
import { LayoutGrid, Menu, X } from 'lucide-react';

// Same floating tray, selection and folded state as the logo comparison.
export function MobileNav({ report = false, current, items, groups }) {
  const [folded, setFolded] = useState(false);
  const sheet = useRef(null),
    restore = useRef(null),
    active = useRef(null);
  function fold(next) {
    setFolded(next);
    requestAnimationFrame(() => (next ? restore : active).current?.focus({ preventScroll: true }));
  }
  return (
    <>
      <nav
        className={'mobileDock ' + (report ? 'reportDock' : 'homeDock')}
        aria-label={report ? 'Report sections' : 'Main sections'}
      >
        {folded ? (
          <button className="dockRestore" ref={restore} onClick={() => fold(false)} aria-expanded="false">
            <Menu size={17} />
            Menu
          </button>
        ) : (
          <div className="dockTray">
            <div className="dockTop">
              <span>{report ? 'Report menu' : 'Menu'}</span>
              <button
                aria-haspopup="dialog"
                onClick={() => {
                  sheet.current.showModal();
                  sheet.current.scrollTop = 0;
                }}
              >
                <LayoutGrid size={15} />
                View all
              </button>
              <button aria-label="Hide menu" onClick={() => fold(true)}>
                <X size={18} />
              </button>
            </div>
            <div className="dockChoices">
              {items.map(([name, Icon, action, id]) => (
                <button
                  key={id}
                  ref={id === current ? active : null}
                  aria-current={id === current ? (report ? 'page' : 'location') : undefined}
                  onClick={action}
                >
                  <Icon size={20} />
                  {name}
                </button>
              ))}
            </div>
          </div>
        )}
      </nav>
      <dialog
        className="menuSheet"
        ref={sheet}
        aria-labelledby="menuHeading"
        onClick={(e) => {
          if (e.target === sheet.current) sheet.current.close();
        }}
      >
        <div className="menuContent">
          <div className="spread">
            <h2 id="menuHeading">{report ? 'Report menu' : 'All options'}</h2>
            <button aria-label="Close menu" onClick={() => sheet.current.close()}>
              <X size={21} />
            </button>
          </div>
          {groups.map(([name, rows]) => (
            <section key={name}>
              <h3>{name}</h3>
              {rows.map(([label, Icon, action]) => (
                <button
                  key={label}
                  onClick={() => {
                    sheet.current.close();
                    action();
                  }}
                >
                  <Icon size={19} />
                  {label}
                </button>
              ))}
            </section>
          ))}
        </div>
      </dialog>
    </>
  );
}
