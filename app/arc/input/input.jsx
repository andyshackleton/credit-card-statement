'use client';
import { RollingDigit } from '../animated-counter/animated-counter';
import { forwardRef, useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { motionTokensV2 as motionTokens } from '../lib/motion-tokens';
import styles from './input.module.css';
const isNumber = (word) => /^\d[\d.,/:]*%?$/.test(word);
function RollingNumber({ word }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState({ word, direction: 1 });
  if (shown.word !== word)
    setShown({
      word,
      direction: parseFloat(word.replace(/,/g, '')) < parseFloat(shown.word.replace(/,/g, '')) ? -1 : 1,
    });
  const characters = word.split('');
  const transition = reduced ? { duration: 0 } : motionTokens.spring.morph;
  return (
    <AnimatePresence initial={false}>
      {characters.map((character, index) => (
        <motion.span
          key={characters.length - index}
          className={styles.column}
          initial={{ width: 0, opacity: 0 }}
          animate={{ width: 'auto', opacity: 1 }}
          exit={{ width: 0, opacity: 0 }}
          transition={transition}
        >
          {/\d/.test(character) ? (
            <RollingDigit digit={Number(character)} direction={shown.direction} reduced={!!reduced} />
          ) : (
            character
          )}
        </motion.span>
      ))}
    </AnimatePresence>
  );
}
function MotionText({ text }) {
  const reduced = useReducedMotion();
  const words = text.split(' ');
  return (
    <>
      <span className={styles.srOnly}>{text}</span>
      <span className={styles.words} aria-hidden="true">
        <AnimatePresence initial={false} mode="popLayout">
          {words.map((word, index) => (
            <motion.span
              key={`${index}:${isNumber(word) ? '#' : word}`}
              className={styles.word}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={
                reduced
                  ? { opacity: 0, transition: { duration: 0 } }
                  : {
                      opacity: 0,
                      transition: {
                        duration: motionTokens.duration.exit,
                        ease: [...motionTokens.ease.standard],
                      },
                    }
              }
              transition={
                reduced
                  ? { duration: 0 }
                  : { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }
              }
            >
              {isNumber(word) ? <RollingNumber word={word} /> : word}
              {index < words.length - 1 ? ' ' : null}
            </motion.span>
          ))}
        </AnimatePresence>
      </span>
    </>
  );
}
function FieldMessage({ id, text, className, alert }) {
  return (
    <AnimatePresence initial={false}>
      {text ? <MessageRow key="message" id={id} text={text} className={className} alert={alert} /> : null}
    </AnimatePresence>
  );
}
function MessageRow({ id, text, className, alert }) {
  const reduced = useReducedMotion();
  const copyRef = useRef(null);
  const [height, setHeight] = useState('auto');
  useEffect(() => {
    const node = copyRef.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setHeight(entry.borderBoxSize?.[0]?.blockSize ?? node.offsetHeight);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    <motion.span
      className={styles.messageSlot}
      initial={reduced ? false : { height: 0, opacity: 0 }}
      animate={{ height, opacity: 1 }}
      exit={{
        height: 0,
        opacity: 0,
        transition: reduced
          ? { duration: 0 }
          : { height: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.instant } },
      }}
      transition={
        reduced
          ? { duration: 0 }
          : { height: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.fast } }
      }
    >
      <span ref={copyRef} id={id} className={className} role={alert ? 'alert' : void 0}>
        <MotionText text={text} />
      </span>
    </motion.span>
  );
}
export const Input = forwardRef(function Input2({ label, description, error, id, className, ...props }, ref) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const hintId = description ? `${controlId}-description` : void 0;
  const errorId = error ? `${controlId}-error` : void 0;
  const describedBy = [props['aria-describedby'], hintId, errorId].filter(Boolean).join(' ') || void 0;
  if (label === void 0 && !description && !error)
    return (
      <input
        {...props}
        id={controlId}
        ref={ref}
        className={[styles.input, className].filter(Boolean).join(' ')}
      />
    );
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={controlId}>
        {label}
      </label>
      <input
        {...props}
        id={controlId}
        ref={ref}
        className={[styles.input, className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : props['aria-invalid']}
        aria-describedby={describedBy}
      />
      {/* Reuse one measured slot when validation replaces the hint. Both can still appear together. */}
      <FieldMessage
        id={hintId ?? errorId}
        text={description || error}
        className={description ? styles.description : styles.error}
        alert={!description && !!error}
      />
      <FieldMessage id={errorId} text={description ? error : void 0} className={styles.error} alert />
    </div>
  );
});
Input.displayName = 'Input';
