const functions = require('firebase-functions');
const admin = require('firebase-admin');

admin.initializeApp();

// Déclencheur pour nouvelles notes (Secondaire)
exports.onNewGradePublished = functions.firestore
  .document('published_grades/{gradeId}')
  .onCreate(async (snap, context) => {
    const gradeData = snap.data();
    
    // Pour chaque élève dans cette évaluation
    for (const studentGrade of gradeData.grades) {
      // Récupérer les infos de l'élève
      let studentDoc = await admin.firestore()
        .collection('students')
        .doc(studentGrade.studentMatricule)
        .get();
      
      if (studentDoc.exists) {
        const studentData = studentDoc.data();
        
        if (studentData.parentId) {
          // Envoyer la notification
          await sendNotificationToParent(
            studentData.parentId,
            '📊 Nouvelle note publiée',
            `${studentData.fullName} a reçu une note en ${gradeData.subject}: ${studentGrade.grade}/${gradeData.maxPoints}`,
            {
              type: 'grades',
              page: 'grades',
              childId: studentGrade.studentMatricule,
              childName: studentData.fullName,
              subject: gradeData.subject,
              grade: studentGrade.grade.toString(),
              maxPoints: gradeData.maxPoints.toString(),
              timestamp: new Date().toISOString()
            }
          );
        }
      }
    }
    
    return null;
  });

// Déclencheur pour nouveaux incidents
exports.onNewIncident = functions.firestore
  .document('incidents/{incidentId}')
  .onCreate(async (snap, context) => {
    const incident = snap.data();
    
    // Récupérer l'élève
    const studentId = incident.studentMatricule || incident.studentId || incident.matricule;
    
    if (studentId) {
      // Chercher l'élève dans toutes les collections
      let studentDoc = await admin.firestore()
        .collection('students')
        .doc(studentId)
        .get();
      
      if (!studentDoc.exists) {
        studentDoc = await admin.firestore()
          .collection('primary_students')
          .doc(studentId)
          .get();
      }
      
      if (!studentDoc.exists) {
        studentDoc = await admin.firestore()
          .collection('kindergarten_students')
          .doc(studentId)
          .get();
      }
      
      if (studentDoc.exists) {
        const studentData = studentDoc.data();
        
        if (studentData.parentId) {
          await sendNotificationToParent(
            studentData.parentId,
            '⚠️ Nouvel incident signalé',
            `Un incident a été signalé pour ${studentData.fullName}: ${incident.type}`,
            {
              type: 'incidents',
              page: 'presence-incidents',
              childId: studentId,
              childName: studentData.fullName,
              incidentType: incident.type,
              severity: incident.severity || 'moyen',
              description: incident.description || '',
              timestamp: new Date().toISOString()
            }
          );
        }
      }
    }
    
    return null;
  });

// Déclencheur pour nouveaux devoirs
exports.onNewHomework = functions.firestore
  .document('homework/{homeworkId}')
  .onCreate(async (snap, context) => {
    const homework = snap.data();
    
    // Récupérer tous les étudiants de cette classe
    const studentsSnapshot = await admin.firestore()
      .collection('students')
      .where('class', '==', homework.className)
      .get();
    
    for (const studentDoc of studentsSnapshot.docs) {
      const studentData = studentDoc.data();
      
      if (studentData.parentId) {
        await sendNotificationToParent(
          studentData.parentId,
          '📚 Nouveau devoir',
          `${studentData.fullName} a un nouveau devoir en ${homework.subject}: ${homework.title}`,
          {
            type: 'homework',
            page: 'homework',
            childId: studentDoc.id,
            childName: studentData.fullName,
            subject: homework.subject,
            title: homework.title,
            dueDate: homework.dueDate ? homework.dueDate.toISOString() : '',
            timestamp: new Date().toISOString()
          }
        );
      }
    }
    
    return null;
  });

// Déclencheur pour nouvelles présences
exports.onNewAttendance = functions.firestore
  .document('student_attendance/{attendanceId}')
  .onCreate(async (snap, context) => {
    const attendance = snap.data();
    
    if (attendance.published === true) {
      // Récupérer l'élève
      const studentId = attendance.studentId;
      
      let studentDoc = await admin.firestore()
        .collection('students')
        .doc(studentId)
        .get();
      
      if (!studentDoc.exists) {
        studentDoc = await admin.firestore()
          .collection('primary_students')
          .doc(studentId)
          .get();
      }
      
      if (!studentDoc.exists) {
        studentDoc = await admin.firestore()
          .collection('kindergarten_students')
          .doc(studentId)
          .get();
      }
      
      if (studentDoc.exists) {
        const studentData = studentDoc.data();
        
        if (studentData.parentId) {
          const statusText = attendance.status === 'present' ? 'présent' : 
                            attendance.status === 'absent' ? 'absent' : 'en retard';
          
          await sendNotificationToParent(
            studentData.parentId,
            '📅 Nouvelle présence',
            `${studentData.fullName} était ${statusText} le ${new Date(attendance.date).toLocaleDateString('fr-FR')}`,
            {
              type: 'attendance',
              page: 'presence-incidents',
              childId: studentId,
              childName: studentData.fullName,
              status: attendance.status,
              date: attendance.date,
              timestamp: new Date().toISOString()
            }
          );
        }
      }
    }
    
    return null;
  });

// Fonction utilitaire pour envoyer les notifications
async function sendNotificationToParent(parentMatricule, title, body, data = {}) {
  try {
    const db = admin.firestore();
    const parentDoc = await db.collection('parents').doc(parentMatricule).get();
    
    if (!parentDoc.exists) {
      console.error(`Parent ${parentMatricule} non trouvé`);
      return false;
    }
    
    const parentData = parentDoc.data();
    const fcmToken = parentData.fcmToken;
    
    if (!fcmToken) {
      console.error(`Aucun token FCM pour le parent ${parentMatricule}`);
      return false;
    }
    
    const message = {
      token: fcmToken,
      notification: {
        title: title,
        body: body,
      },
      data: data,
      android: {
        priority: 'high',
      },
      apns: {
        payload: {
          aps: {
            sound: 'default',
            badge: 1,
          }
        }
      }
    };
    
    await admin.messaging().send(message);
    console.log(`Notification envoyée à ${parentMatricule}: ${title}`);
    return true;
    
  } catch (error) {
    console.error(`Erreur envoi notification à ${parentMatricule}:`, error);
    return false;
  }
}