'use client';
import { useState } from 'react';
import * as AccordionPrimitive from '@radix-ui/react-accordion';
import { ChevronDown } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { motionTokens } from '../lib/motion-tokens';
import styles from './accordion.module.css';
const panelOpen = { height: 'auto', opacity: 1, visibility: 'visible' };
const panelClosed = { height: 0, opacity: 0, transitionEnd: { visibility: 'hidden' } };
const contentOpen = { y: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' } };
const contentClosed = { y: -6, filter: `blur(${motionTokens.blur.subtle}px)` };
const panelMotion = {
  open: {
    ...panelOpen,
    transition: {
      height: motionTokens.spring.smooth,
      opacity: { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] },
    },
  },
  closed: {
    ...panelClosed,
    transition: {
      height: motionTokens.spring.smooth,
      opacity: { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.standard] },
    },
  },
};
const contentMotion = {
  open: {
    ...contentOpen,
    transition: {
      y: motionTokens.spring.smooth,
      filter: { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] },
    },
  },
  closed: {
    ...contentClosed,
    transition: { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.standard] },
  },
};
const panelStill = {
  open: { ...panelOpen, transition: { duration: 0 } },
  closed: { ...panelClosed, transition: { duration: 0 } },
};
const contentStill = {
  open: { ...contentOpen, transition: { duration: 0 } },
  closed: { ...contentClosed, transition: { duration: 0 } },
};
export function Accordion({ items, defaultOpen = 0, size = 'md', value, onValueChange, className }) {
  const initialValue =
    defaultOpen >= 0 && defaultOpen < items.length ? (items[defaultOpen].id ?? String(defaultOpen)) : '';
  const [internalValue, setOpenValue] = useState(initialValue);
  const openValue = value ?? internalValue;
  const reduced = useReducedMotion();
  return (
    <AccordionPrimitive.Root
      className={[styles.accordion, size === 'lg' ? styles.lg : '', className].filter(Boolean).join(' ')}
      type="single"
      collapsible
      value={openValue}
      onValueChange={(next) => {
        setOpenValue(next);
        onValueChange?.(next);
      }}
    >
      {items.map((item, index) => {
        const itemValue = item.id ?? String(index);
        const open = openValue === itemValue;
        return (
          <AccordionPrimitive.Item className={styles.item} value={itemValue} key={itemValue}>
            <AccordionPrimitive.Header className={styles.header}>
              <AccordionPrimitive.Trigger className={styles.trigger}>
                <span>{item.title}</span>
                <motion.span
                  className={styles.icon}
                  data-accordion-icon=""
                  initial={false}
                  animate={{ rotate: open ? 180 : 0 }}
                  transition={reduced ? { duration: 0 } : motionTokens.spring.snappy}
                >
                  <ChevronDown size={18} />
                </motion.span>
              </AccordionPrimitive.Trigger>
            </AccordionPrimitive.Header>
            {/* Radix keeps semantics and ids; motion owns the height so a toggle mid-flight retargets instead of restarting. */}
            <AccordionPrimitive.Content forceMount asChild>
              <motion.div
                inert={!open}
                aria-hidden={!open}
                className={styles.panel}
                initial={false}
                animate={open ? 'open' : 'closed'}
                variants={reduced ? panelStill : panelMotion}
              >
                <motion.div className={styles.panelInner} variants={reduced ? contentStill : contentMotion}>
                  {item.content}
                </motion.div>
              </motion.div>
            </AccordionPrimitive.Content>
          </AccordionPrimitive.Item>
        );
      })}
    </AccordionPrimitive.Root>
  );
}
export default Accordion;
