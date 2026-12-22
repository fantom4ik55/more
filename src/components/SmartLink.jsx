import { Link } from 'react-router-dom';
import HashLink from './HashLink.jsx';

export default function SmartLink({ href, children, ...rest }) {
  if (!href) return <span {...rest}>{children}</span>;
  if (href.startsWith('#')) return <HashLink to={href} {...rest}>{children}</HashLink>;
  if (href.startsWith('/')) return <Link to={href} {...rest}>{children}</Link>;
  return <a href={href} {...rest}>{children}</a>;
}