// The student registration Excel import's columns as the preview and the
// error report name them, in the sheet's order. `required` mirrors the
// server (src/modules/submissions/students.import.js), which is the judge of
// every row.

export const STUDENT_TYPES = [
  { value: "school", label: "शालेय विद्यार्थी (School Student)", hint: "Varg, name, gender, DOB, caste, parent and class." },
  { value: "college", label: "महाविद्यालयीन विद्यार्थी (College Student)", hint: "The full college form: contact, course, address, emergency contact." },
];

const c = (key, label, required = true) => ({ key, label, required });

export const STUDENT_IMPORT_COLUMNS = {
  school: [
    c("varg", "Varg / Location"),
    c("name", "Full Name"),
    c("gender", "Gender"),
    c("dateOfBirth", "Date of Birth"),
    c("caste", "Caste / Category"),
    c("parentGuardianName", "Parent / Guardian Name"),
    c("standard", "Class / Standard"),
    c("contactNumber", "Student / Guardian Contact Number", false),
  ],
  college: [
    c("varg", "Varg / Location"),
    c("name", "Full Name"),
    c("mobile", "Mobile Number"),
    c("education", "Education"),
    c("gender", "Gender"),
    c("dateOfBirth", "Date of Birth"),
    c("caste", "Caste / Category"),
    c("whatsappNumber", "WhatsApp Number"),
    c("course", "Course"),
    c("address", "Permanent Address"),
    c("parentGuardianName", "Parent / Guardian Name"),
    c("district", "District"),
    c("cityTaluka", "City / Taluka"),
    c("pinCode", "Pin Code"),
    c("emergencyContactName", "Emergency Contact Name"),
    c("emergencyContactRelationship", "Emergency Contact Relation"),
    c("emergencyContactPhone", "Emergency Contact Phone"),
    c("bloodGroup", "Blood Group", false),
    c("email", "Email ID", false),
    c("rollNumber", "Roll Number", false),
    c("languagesKnown", "Languages Known", false),
    c("skills", "Computer / Digital Skills / Special Talents", false),
  ],
};

export const studentColumnLabel = (type, key) => STUDENT_IMPORT_COLUMNS[type]?.find((x) => x.key === key)?.label ?? key;
