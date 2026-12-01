import styles from './Loader.module.css';
export default function Loader({ size = '1px', className = '' }) {
  return <span aria-hidden className={`${styles.loader} ${className}`} style={{ '--size': size }} />;
}
