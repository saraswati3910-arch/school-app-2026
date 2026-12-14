# School Class Admin — Mobile Interface Design

## Product intent

School Class Admin is a focused, local-first register for school staff who need to maintain class lists, record daily attendance, keep parent and guardian contact details current, and arrange temporary teacher cover. The experience is designed for portrait phones, with familiar iOS hierarchy, large touch targets, short forms, and primary actions positioned within easy one-handed reach.

## Screen list

| Screen | Primary content and functionality |
|---|---|
| Dashboard | A compact daily overview showing today’s date, attendance progress, teacher availability, and quick actions for students, attendance, teachers, and proxy cover. |
| Students | A searchable, class-filtered roster for classes 1–10. Staff can view a student’s family contact information and start adding a student. |
| Student detail | Displays and edits student name, class, parent names, guardian name, guardian phone number, and an optional note. Includes a protected delete action. |
| Attendance | Lets staff select a class and date, then mark every student Present, Absent, or Late using clear state buttons. Saves a reusable daily record. |
| Teachers | Shows teachers, their subject or role, assigned class, and availability. Staff can add, edit, and remove teacher records. |
| Proxy class | Lets staff select the absent teacher, date, class, and period, then assigns a currently available teacher as cover. Existing cover arrangements are visible and removable. |

## Key user flows

| Goal | Flow |
|---|---|
| Add or update a student | Students tab → choose class or search → Add Student or select student → complete family details → Save. |
| Take attendance | Attendance tab → choose class and date → mark each learner → Save Attendance → return to a visible completion state. |
| Add or update a teacher | Teachers tab → Add Teacher or select a teacher → edit name, subject, class, and availability → Save. |
| Arrange proxy cover | Proxy tab → choose date, class, absent teacher, and period → select a teacher marked available → Assign Cover. |

## Data and interaction rules

Each record is stored on the device so the app works without a school account or network connection. The app begins empty and makes no assumptions about real student, parent, guardian, or teacher records. The user can manage any of the ten classes through a shared class picker.

Forms use labelled inputs rather than placeholders as labels. Destructive actions require confirmation. Attendance uses a small segmented control per student with Present selected by default for a new record; saved records can be reopened and corrected. Proxy choices only show teachers marked as available, and the form prevents assigning the selected absent teacher as their own replacement.

## Color choices

| Token | Color | Rationale |
|---|---|---|
| Primary | `#1D4ED8` | A calm academic blue for navigation, primary actions, and selected controls. |
| Background | `#F7F9FC` | A soft cool-white surface that keeps long lists easy to scan. |
| Surface | `#FFFFFF` | Clean cards and forms with restrained elevation. |
| Foreground | `#102A43` | High-contrast navy for student and teacher information. |
| Success | `#15803D` | Clear confirmation for present attendance and available teachers. |
| Warning | `#B45309` | Distinguishes late attendance and scheduling attention. |
| Error | `#B91C1C` | Indicates absence, unavailable status, and destructive actions. |

## Accessibility and layout

The visual layout follows iOS conventions: a native-style bottom tab bar, clear page titles, grouped form sections, high-contrast text, and persistent labels. Row targets are at least 44 points tall. The app avoids dense tables in favour of vertically stacked cards and list rows that remain readable on a 9:16 screen.
