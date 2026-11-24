import { StudentApp } from '@/components/student/StudentApp';
import './student.css';

/** Served as a static file, so hundreds of students can open it at once. The form itself comes from /api/form. */
export default function Page() { return <StudentApp />; }
