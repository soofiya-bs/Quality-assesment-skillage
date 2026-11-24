import type { Item, Level, Part } from './types';
import { FIVE, slug } from './logic';

/** The starting form: every question in "Feedback Quality Record", in PDF order. Admins edit a copy in the database. */

const item = (label: string): Item => ({ key: slug(label), label });
// Short builders for the answer fields a question is made of.
const single = (options: string[], more?: Partial<Part>): Part => ({ k: 'choice', type: 'single', options, ...more });
const multi = (options: string[], more?: Partial<Part>): Part => ({ k: 'choices', type: 'multi', options, ...more });
const matrix = (rows: string[], more?: Partial<Part>): Part => ({ k: 'rate', type: 'matrix', rows: rows.map(item), scale: FIVE, ...more });
const grid = (rows: string[] | null, cols: string[], more?: Partial<Part>): Part => ({
  k: 'grid', type: 'grid', ...(rows ? { rows: rows.map(item) } : {}), cols: cols.map(item), ...more });
const text = (more?: Partial<Part>): Part => ({ k: 'text', type: 'text', lines: 3, maxLength: 5000, ...more });
const short = (more?: Partial<Part>): Part => ({ k: 'name', type: 'short', ...more });

export const DEFAULT_FACULTY = ['Sajeer Sir', 'Luthufulla Sir', 'Fahmiya Mam', 'Shahana Mam', 'Amrutha Mam', 'Hiba Mam',
  'Imthisha Mam', 'Shamna Mam', 'Dilfa Mam', 'Anshid Sir', 'Rijas Sir', 'Sahal Sir', 'Soofiya Mam'];

const QUALITY = ['Very Poor', 'Poor', 'Neutral', 'Good', 'Excellent'];
const FACULTY_ASPECTS = ['Teaching', 'Communication', 'Approachability', 'Classroom Behaviour',
  'Outside-Class Behaviour', 'Student Support & Encouragement'];
const CLASSROOM_ASPECTS = ['Seating arrangements', 'Cleanliness', 'Electric Connectivity',
  'Internet Connectivity', 'Device availability'];


export const DEFAULT_LEVELS: Level[] = [
  {
    id: 'I', name: 'Initial Level', blurb: 'Admission, Life Lab, Edusap and first impressions', color: '#cfe2f3',
    sections: [
      { title: 'Pre-Admission Experiences', questions: [
        { id: 'I.pre.1', n: '1', text: 'Through which source did you first hear about Skillage Academy?',
          parts: [single(['Social Media', 'Friends or Family', 'Online Search', 'Advertisements', 'Website'], { other: 'Other' })] },
        { id: 'I.pre.2', n: '2', text: 'How would you rate your experience with the academic counsellor during admission?',
          parts: [short({ label: 'Academic Counsellor Name' }),
            matrix(['Course details', 'Course fees', 'Course syllabus', 'Learning outcomes'], { label: 'Aspects' })] },
      ] },
      { title: 'Life Lab Programme', questions: [
        { id: 'I.lab.1', n: '1', text: 'Have you attended the Life Lab programme?', parts: [single(['Yes', 'No'])] },
        { id: 'I.lab.2', n: '2', text: 'How would you describe your overall experience, and to what extent did the programme help you improve?',
          naWhen: { key: 'I.lab.1.choice', is: 'No' },
          parts: [matrix(['Confidence', 'Overcoming stage fear', 'Reducing shyness', 'Communication skills', 'Interaction skills',
            'Emotional well-being', 'Positive attitude and mindset', 'Self-belief'], { label: 'Areas of Development' }),
            text({ label: 'Share your Experience' })] },
        { id: 'I.lab.3', n: '3', text: 'Before attending the Life Lab programme, what were your expectations, and how would you describe your experience after completing it?',
          naWhen: { key: 'I.lab.1.choice', is: 'No' }, parts: [text({ lines: 5 })] },
      ] },
      { title: 'Edusap Account Access and Technical Support', questions: [
        { id: 'I.edu.1', n: '1', text: 'Have you received access to your Edusap account?',
          parts: [single(['Yes', 'No', 'Received access after a delay.'])] },
        { id: 'I.edu.2', n: '2', text: 'Have you experienced any of the following issues while using Edusap?', hint: 'Select all that apply.',
          naWhen: { key: 'I.edu.1.choice', is: 'No' },
          parts: [multi(['Login difficulties', 'Loading problems', 'Missing files or materials', 'Download failures',
            'Other technical issues', 'No technical issues experienced.'], { exclusive: 'No technical issues experienced.' })] },
      ] },
      { title: 'Classroom Environment', questions: [
        { id: 'I.cls.1', n: '1', text: 'How would you evaluate the following aspects of your classroom environment?',
          parts: [matrix(CLASSROOM_ASPECTS, { label: 'Aspects' })] },
        { id: 'I.cls.2', n: '2', text: 'Have you experienced any difficulties with the classroom environment that affected your comfort during sessions? Describe them.',
          parts: [text()] },
      ] },
      { title: 'Faculty and Staff Interaction', questions: [
        { id: 'I.fac.1', n: '1', text: 'How would you rate your overall interactions with faculty and staff?',
          parts: [short({ label: 'Faculty Name', suggest: true }),
            matrix(['Professional behaviour', 'Approachability', 'Willingness to provide support', 'Communication with students',
              'Positive Connection'], { label: 'Aspects' })] },
        { id: 'I.fac.2', n: '2', text: 'Which faculty member has made the most positive impact on your learning experience, and why?',
          parts: [{ k: 'names', type: 'list', label: 'Faculty', count: 3, suggest: true }, text({ k: 'reason', label: 'Reason' })] },
        { id: 'I.fac.3', n: '3', text: 'Can you describe any interaction with faculty members or staff that positively or negatively influenced your experience at the institute?',
          parts: [text()] },
      ] },
      { title: 'Suggestions and Commitment', questions: [
        { id: 'I.end.1', text: 'What suggestions or improvements would you like to recommend to the academy regarding the admission process, academic sessions, student support, facilities or overall learning experience?',
          parts: [text({ lines: 6 })] },
        { id: 'I.end.2', text: 'Commitment',
          parts: [{ k: 'agree', type: 'check', label: 'I am ready to learn, explore new opportunities, and develop my skills throughout my journey at Skillage Academy. I will actively participate in activities, take on challenges, and work towards becoming a better version of myself.' },
            { k: 'date', type: 'date', label: 'Date' },
            short({ k: 'sign', label: 'Signature', hint: 'Type your full name as your signature', script: true })] },
      ] },
    ],
  },
  {
    id: 'P', name: 'Progress Level', blurb: 'Syllabus, activities, mock interviews and faculty support', color: '#d9ead3',
    sections: [
      { title: 'Academic Progress & Syllabus Delivery', questions: [
        { id: 'P.aca.1', n: '1', text: 'How would you rate the syllabus coverage of each subject so far?',
          parts: [{ k: 'subj', type: 'subjects', label: 'Subjects', count: 5 }, text({ label: 'Share your Experience' })] },
        { id: 'P.aca.2', n: '2', text: 'Are the academic sessions being conducted according to the planned schedule, and are the topics being covered as communicated?',
          parts: [single(['Yes, sessions and topics are progressing as planned.', 'Sessions are regular, but some topics are pending.',
            'Sessions are frequently delayed or rescheduled.', 'Both scheduling and syllabus coverage have been affected.']),
            text({ k: 'reason', label: 'Please specify your reason', lines: 2,
              optionalWhen: { key: 'P.aca.2.choice', is: 'Yes, sessions and topics are progressing as planned.' } })] },
        { id: 'P.aca.3', n: '3', text: 'Have you experienced any difficulties understanding the topics covered so far due to teaching pace, insufficient explanation or lack of clarification? If yes, identify the difficulties and explain how they have affected your learning.',
          parts: [text()] },
      ] },
      { title: 'Activities, Programmes & Skill Development', questions: [
        { id: 'P.act.1', n: '1', text: 'Which of the following activities or programmes have you attended during the past months?', hint: 'Select all that apply.',
          naOk: true,
          parts: [multi(['Circle Time', 'Insight Hours', 'Student Teacher', 'Guest Talk / S- Talk', 'Group Activities'],
            { other: 'Other programmes (please specify)' })] },
        { id: 'P.act.2', n: '2', text: 'To what extent have the activities and programmes you attended contributed to improving the following skills?',
          parts: [grid(['Activity Hours', 'Insight Hours', 'Guest Talk', 'Student Teacher', 'Group Activities'],
            ['Communication', 'Presentation', 'Confidence', 'Teamwork', 'Leadership'], { label: 'Activity', rowNa: 'Not attended' })] },
        { id: 'P.act.3', n: '3', text: 'Among the activities you have attended, which one has contributed the most to your personal and professional skill development? Select the activity and explain what improvements you have noticed in yourself.',
          naOk: true,
          parts: [single(['Activity Hours', 'Insight Hours', 'Guest Talk', 'Student Teacher', 'Group Activities']),
            text({ k: 'reason', label: 'Reason / Improvements noticed' })] },
        { id: 'P.act.4', n: '4', text: 'Which of the activities you attended has contributed the least to your skill development? Explain why you feel the activity has not provided the expected improvement or impact.',
          parts: [text({ lines: 5 })] },
        { id: 'P.act.5', n: '5', text: "Compared to when you joined, how much have your communication, presentation, confidence, and interpersonal skills improved? Mention specific changes you've noticed.",
          parts: [text()] },
        { id: 'P.act.6', n: '6', text: "What improvements would you suggest to make the academy's activities and programmes more effective in developing your personal and professional skills?",
          parts: [text()] },
      ] },
      { title: 'Mock Interview & Career Preparation', questions: [
        { id: 'P.moc.1', n: '1', text: 'How would you rate the overall organisation of the mock interview, including scheduling, interviewer preparation, interview process and feedback?',
          naOk: true, parts: [single(QUALITY, { scaleStyle: true })] },
        { id: 'P.moc.2', n: '2', text: 'How much has participating in mock interviews improved your confidence, communication and ability to answer interview questions?',
          naOk: true, parts: [matrix(['Interview confidence', 'Communication', 'Answering interview questions', 'Professional presentation'], { label: 'Skill' })] },
        { id: 'P.moc.3', n: '3', text: 'Which interviewers have conducted your mock interviews so far?',
          naOk: true, parts: [{ k: 'names', type: 'list', label: 'Interviewer', count: 3 }] },
        { id: 'P.moc.4', n: '4', text: "How helpful was the interviewers' feedback in identifying what you did well and what you needed to improve? How did it help you perform better in your next mock interview?",
          naOk: true, parts: [text()] },
      ] },
      { title: 'Faculty Performance & Academic Support', questions: [
        { id: 'P.fac.1', n: '1', text: "How would you rate the faculty's overall performance and academic support?",
          parts: [single(QUALITY.slice().reverse())] },
        { id: 'P.fac.2', n: '2', text: 'When you approach faculty with academic doubts or require additional support, how consistently do you receive proper assistance?',
          parts: [single(['Always receive timely assistance.', 'Usually receive assistance, with occasional delays.',
            'Sometimes receive assistance after repeated follow-ups.', 'Frequently experience unresolved doubts or insufficient support.',
            'Have not approached faculty for additional support.'])] },
        { id: 'P.fac.3', n: '3', text: 'Have you experienced any difficulties with faculty communication, behaviour, availability or support, either inside or outside the classroom? If yes, describe the situation and how it affected your learning experience.',
          parts: [text({ lines: 5 })] },
        { id: 'P.fac.4', n: '4', text: 'Please rate each faculty member based on your experience with their teaching, communication, behaviour and support both inside and outside the classroom.',
          parts: [grid(null, FACULTY_ASPECTS, { rowsFrom: 'faculty', label: 'Faculty Name', rowNa: 'Not my faculty' })] },
      ] },
      { title: 'Classroom Environment', questions: [
        { id: 'P.cls.1', n: '1', text: 'How would you evaluate the following aspects of your classroom environment?',
          parts: [matrix(CLASSROOM_ASPECTS, { label: 'Aspects' })] },
        { id: 'P.cls.2', n: '2', text: 'Have you experienced any difficulties with the classroom environment that affected your comfort during sessions? Describe them.',
          parts: [text()] },
        { id: 'P.cls.3', n: '3', text: 'Based on your experience over the past three months, what specific improvements would you recommend regarding academic delivery, faculty support, activities, programmes, facilities or student services?',
          parts: [text({ lines: 5 })] },
        { id: 'P.cls.4', n: '4', text: 'What suggestions would you like to share to improve your overall learning experience at the academy?',
          parts: [text({ lines: 5 })] },
      ] },
    ],
  },
  {
    id: 'D', name: 'Development Level', blurb: 'Learning exposure, faculty effectiveness and personal growth', color: '#fff2cc',
    sections: [
      { title: 'Academic Development', questions: [
        { id: 'D.aca.1', n: '1', text: 'How would you evaluate your academic learning experience in the following areas?',
          parts: [matrix(['Clarity of syllabus and topics', 'Appropriateness of teaching pace', 'Understanding of subjects taught'], { label: 'Aspects' })] },
        { id: 'D.aca.2', n: '2', text: 'How helpful are practical sessions and real-life examples in improving your understanding of the subjects?',
          parts: [single(['Not Helpful', 'Slightly Helpful', 'Moderately Helpful', 'Helpful', 'Very Helpful'])] },
        { id: 'D.aca.3', n: '3', text: 'Describe how practical sessions or real-life examples have supported your learning. Mention any areas where you feel more practical exposure is needed.',
          parts: [text()] },
      ] },
      { title: 'Learning Activities And Exposure', questions: [
        { id: 'D.act.4', n: '4', text: 'How effective have the Expert Talk sessions been in improving your knowledge and understanding of industry practices?',
          parts: [single(['Not Effective', 'Slightly Effective', 'Moderately Effective', 'Effective', 'Very Effective', 'Not Attended'])] },
        { id: 'D.act.5', n: '5', text: 'Which of the following activities have contributed most to your learning and skill development?', hint: 'Select up to two.',
          parts: [multi(['Practical Sessions', 'Presentation Activities', 'Expert Talk Sessions', 'Group Activities', 'Mock Interviews'], { other: 'Other', maxChoices: 2 })] },
        { id: 'D.act.6', n: '6', text: 'How have these activities helped you develop your skills or improve your learning experience?', parts: [text()] },
        { id: 'D.act.7', n: '7', text: 'What additional activities or learning opportunities would you recommend to make the course more beneficial and engaging?', parts: [text()] },
      ] },
      { title: 'Faculty Effectiveness', questions: [
        { id: 'D.fac.1', n: '1', text: 'How would you evaluate the faculty members in the following areas?',
          parts: [matrix(['Approachability for doubts', 'Encouraging student participation', 'Making sessions interactive', 'Using real-life examples'], { label: 'Aspects' })] },
        { id: 'D.fac.2', n: '2', text: 'Describe any teaching approaches or faculty interactions that have positively influenced your learning. Mention any improvements you would suggest.',
          parts: [text()] },
        { id: 'D.fac.3', n: '3', text: 'Please rate each faculty member based on your experience with their teaching, communication, behaviour and support both inside and outside the classroom.',
          parts: [grid(null, FACULTY_ASPECTS, { rowsFrom: 'faculty', label: 'Faculty Name', rowNa: 'Not my faculty' })] },
      ] },
      { title: 'Personal And Professional Development', questions: [
        { id: 'D.per.1', n: '1', text: 'Compared to when you first joined the course, how has your confidence developed?',
          parts: [single(['Significantly Decreased', 'Slightly Decreased', 'Remained the Same', 'Slightly Improved', 'Significantly Improved'])] },
        { id: 'D.per.2', n: '2', text: 'How would you evaluate your current preparedness for a professional workplace environment?',
          parts: [single(['Not Prepared', 'Slightly Prepared', 'Moderately Prepared', 'Well Prepared', 'Very Well Prepared'])] },
        { id: 'D.per.3', n: '3', text: 'Which of the following skills have you noticed the most improvement in during your course?', hint: 'Select up to three.',
          parts: [multi(['Communication Skills', 'Presentation and Public Speaking', 'Confidence', 'Teamwork and Collaboration', 'Problem-Solving',
            'Professional Behaviour', 'Time Management'], { other: 'Other', maxChoices: 3 })] },
        { id: 'D.per.4', n: '4', text: 'Describe how your selected skills have improved and mention any experiences or activities that contributed to this development.',
          parts: [text()] },
      ] },
      { title: 'Suggestions And Improvements', questions: [
        { id: 'D.sug.1', text: 'How would you describe your personal growth and overall happiness during your time at Skillage Academy so far?', parts: [text({ lines: 6 })] },
        { id: 'D.sug.2', text: 'Based on your experience so far, what improvements would you recommend in the academic sessions, faculty support, learning activities or overall course structure to support your further development?',
          parts: [text({ lines: 6 })] },
      ] },
    ],
  },
  {
    id: 'F', name: 'Final Level', blurb: 'Facilities, internship, readiness and your open letter', color: '#f4cccc',
    sections: [
      { title: 'Facilities And Academic Quality', questions: [
        { id: 'F.qua.1', n: '1', text: 'How would you evaluate the following facilities and infrastructure provided by the academy?',
          parts: [matrix(['Classroom facilities', 'Seating arrangements', 'Cleanliness and maintenance', 'Digital equipment and resources'], { label: 'Aspects' })] },
        { id: 'F.qua.2', n: '2', text: 'What improvements would you suggest to make the learning environment more comfortable and effective?', parts: [text()] },
        { id: 'F.qua.3', n: '3', text: 'How would you evaluate the teaching quality and support provided by faculty members throughout your course?',
          parts: [matrix(['Teaching quality', 'Approachability for doubts', 'Support and guidance', 'Student–teacher interaction'], { label: 'Aspects' })] },
        { id: 'F.qua.4', n: '4', text: 'Which teaching approaches or faculty interactions contributed most to your learning? What changes would you recommend?', parts: [text()] },
      ] },
      { title: 'Activities And Academic Exposure', questions: [
        { id: 'F.act.1', n: '1', text: 'How would you evaluate the following activities and programmes conducted during your course journey?',
          parts: [matrix(['Activity Hours', 'Expert Talk', 'Business Presentation', 'Mock Interview', 'Book Talk Event', 'Internship', 'Cultural Program'],
            { label: 'Activities / Programmes', rowNa: 'Not attended' })] },
        { id: 'F.act.2', n: '2', text: 'How have the academic activities and programmes contributed to your personal and professional development?',
          hint: 'Mention how they helped you improve your presentation skills, interview confidence, communication or overcome stage fear and hesitation.', parts: [text()] },
        { id: 'F.act.3', n: '3', text: 'Which activity or programme had the greatest impact on your development, and what made it particularly valuable?', parts: [text()] },
        { id: 'F.act.4', n: '4', text: 'What additional activities or changes would you recommend to make future academic activities more effective?', parts: [text()] },
      ] },
      { title: 'Internship Participation & Development', questions: [
        { id: 'F.int.1', n: '1', text: 'Which internship programme did you attend?', hint: 'Select all that apply.',
          parts: [multi(['BDE Intern', 'Sales Intern', 'Admin Executive Intern', 'HR Assistant Intern', 'Operations Intern',
            'Placement Assistant Intern', 'Not attended'], { exclusive: 'Not attended' })] },
        { id: 'F.int.2', n: '2', text: 'How has your internship experience helped prepare you for future job opportunities?',
          naWhen: { key: 'F.int.1.choices', is: 'Not attended' }, parts: [text()] },
      ] },
      { title: 'Personal And Professional Development', questions: [
        { id: 'F.per.1', n: '1', text: 'Compared to when you joined the academy, how would you evaluate your development in the following areas?',
          parts: [matrix(['Professional confidence', 'Communication skills', 'Presentation skills', 'Soft skills', 'Personal grooming'],
            { label: 'Areas of Development', scale: ['No Improvement', 'Slight Improvement', 'Moderate Improvement', 'Significant Improvement'] })] },
        { id: 'F.per.2', n: '2', text: 'How prepared do you feel to apply your knowledge and skills in a professional workplace related to your course?',
          parts: [single(['Not Prepared', 'Slightly Prepared', 'Moderately Prepared', 'Well Prepared', 'Very Well Prepared'])] },
        { id: 'F.per.3', n: '3', text: 'Do you believe the course will serve as a stepping stone towards your career goals? Explain how the knowledge, skills and experiences gained during the course will support your future career.',
          parts: [text()] },
      ] },
      { title: 'Overall Course Experience', questions: [
        { id: 'F.all.1', n: '1', text: 'How would you rate your overall experience with the Business Administration / Hospital Management course?',
          parts: [single(QUALITY, { scaleStyle: true })] },
        { id: 'F.all.2', n: '2', text: 'Would you recommend Skillage Academy to your friends or family members who are interested in pursuing a similar course?',
          parts: [single(['Yes', 'No', 'Not Sure'])] },
        { id: 'F.all.3', n: '3', text: 'How satisfied are you with the overall value you received from the academy, considering the knowledge, skills, training and support provided in relation to the fees you paid?',
          parts: [single(['Very Dissatisfied', 'Dissatisfied', 'Neutral', 'Satisfied', 'Very Satisfied'])] },
      ] },
      { title: 'Open Letter', questions: [
        { id: 'F.let.12', n: '12', text: 'Write an open letter to Skillage Academy sharing your overall journey, memorable experiences, achievements, challenges and final thoughts. You may also include your appreciation, concerns or recommendations.',
          parts: [text({ lines: 16, maxLength: 20000 })] },
      ] },
    ],
  },
];

export const DEFAULT_SETTINGS = {
  title: 'Feedback Quality Record',
  intro: 'Enter your batch, then choose the feedback level you have been asked to complete. Your answers are saved on this device until you submit.',
  open: true,
  closedMessage: 'This form is closed at the moment. Please check with your faculty.',
};
