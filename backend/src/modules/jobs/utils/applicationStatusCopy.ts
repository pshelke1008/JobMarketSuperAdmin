export interface ApplicationStatusCopy {
  notificationTitle: string;
  notificationMessage: string;
  emailSubject: string;
  emailHeading: string;
  emailMessage: string;
  emailStatusLabel: string;
  emailStatusText: string;
  emailNextStep: string;
}

export function getApplicationStatusCopy(
  status: string,
  jobTitle: string,
  companyName: string
): ApplicationStatusCopy {
  if (status.trim().toLowerCase() === 'rejected') {
    return {
      notificationTitle: 'Update on your application',
      notificationMessage:
        `Thank you for applying for the ${jobTitle} role at ${companyName}. ` +
        'The hiring team has decided to move forward with other candidates. ' +
        'We appreciate your time and wish you the best in your job search.',
      emailSubject: `An update on your application for ${jobTitle}`,
      emailHeading: 'Thank you for your interest',
      emailMessage:
        `Thank you for applying for the ${jobTitle} position at ${companyName}. ` +
        'After careful consideration, the hiring team has decided to move forward with other candidates for this role. ' +
        'We appreciate the time and effort you invested in your application, and encourage you to explore other opportunities on GreatKaam. ' +
        'We wish you every success in your job search.',
      emailStatusLabel: 'Hiring team update',
      emailStatusText: 'Moving forward with other candidates',
      emailNextStep:
        'You can continue exploring new roles and opportunities that match your goals on GreatKaam.',
    };
  }

  const formattedStatus = status.toUpperCase();
  return {
    notificationTitle: `Application Status: ${formattedStatus}`,
    notificationMessage:
      `Your application for "${jobTitle}" at ${companyName} is now ${formattedStatus}`,
    emailSubject: `Application Update: ${jobTitle} - ${formattedStatus}`,
    emailHeading: 'Application Status Updated',
    emailMessage:
      `your application status for ${jobTitle} at ${companyName} has been updated to ${formattedStatus}.`,
    emailStatusLabel: 'New Status',
    emailStatusText: formattedStatus,
    emailNextStep:
      'Log into your candidate dashboard to track your application details and upcoming schedule.',
  };
}
