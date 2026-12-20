import { Link } from 'react-router-dom';
import { EmptyState, PageHeader } from '../components/ui.jsx';

export default function NotFound() {
  return (
    <div className="page">
      <PageHeader title="Страница не найдена" />
      <EmptyState icon="search" title="Такой страницы нет" text="Проверьте адрес или вернитесь на главную." action={<Link to="/" className="btn">На главную</Link>} />
    </div>
  );
}
