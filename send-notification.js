// send-notification.js
const admin = require('firebase-admin');
const serviceAccount = require('./serviceAccountKey.json');

// Initialiser Firebase Admin SDK
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: 'https://theo1d.firebaseio.com'
});

async function sendNotificationToParent(parentMatricule, title, body, data = {}) {
  try {
    // Récupérer le token FCM du parent depuis Firestore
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
    
    // Construire le message
    const message = {
      token: fcmToken,
      notification: {
        title: title,
        body: body,
      },
      data: data,
      android: {
        priority: 'high',
        notification: {
          sound: 'default',
          channelId: 'default',
          priority: 'high',
        }
      },
      apns: {
        payload: {
          aps: {
            sound: 'default',
            badge: 1,
          }
        }
      },
      webpush: {
        notification: {
          icon: 'https://your-domain.com/icon-192x192.png',
          badge: 'https://your-domain.com/icon-72x72.png',
          vibrate: [200, 100, 200],
        },
        fcmOptions: {
          link: 'https://your-domain.com',
        }
      }
    };
    
    // Envoyer la notification
    const response = await admin.messaging().send(message);
    console.log('Notification envoyée avec succès:', response);
    return true;
    
  } catch (error) {
    console.error('Erreur envoi notification:', error);
    return false;
  }
}

// Exemple d'utilisation
async function notifyNewGrade(studentMatricule, studentName, subject, grade) {
  // Récupérer le parent de l'élève
  const db = admin.firestore();
  
  // Chercher l'élève dans les différentes collections
  let studentDoc = await db.collection('students').doc(studentMatricule).get();
  let parentMatricule = null;
  
  if (studentDoc.exists) {
    parentMatricule = studentDoc.data().parentId;
  } else {
    studentDoc = await db.collection('primary_students').doc(studentMatricule).get();
    if (studentDoc.exists) {
      parentMatricule = studentDoc.data().parentId;
    } else {
      studentDoc = await db.collection('kindergarten_students').doc(studentMatricule).get();
      if (studentDoc.exists) {
        parentMatricule = studentDoc.data().parentId;
      }
    }
  }
  
  if (!parentMatricule) {
    console.error(`Parent non trouvé pour l'élève ${studentMatricule}`);
    return false;
  }
  
  // Envoyer la notification
  return await sendNotificationToParent(
    parentMatricule,
    '📊 Nouvelle note publiée',
    `${studentName} a reçu une note en ${subject}: ${grade}`,
    {
      type: 'grades',
      page: 'grades',
      childId: studentMatricule,
      childName: studentName,
      subject: subject,
      grade: grade.toString(),
      timestamp: new Date().toISOString()
    }
  );
}

// Fonction pour notifier un nouvel incident
async function notifyNewIncident(studentMatricule, studentName, incidentType, severity) {
  // Récupérer le parent de l'élève (même logique que ci-dessus)
  // ...
  
  return await sendNotificationToParent(
    parentMatricule,
    '⚠️ Nouvel incident signalé',
    `Un incident de type "${incidentType}" a été signalé pour ${studentName}`,
    {
      type: 'incidents',
      page: 'presence-incidents',
      childId: studentMatricule,
      childName: studentName,
      incidentType: incidentType,
      severity: severity,
      timestamp: new Date().toISOString()
    }
  );
}

// Fonction pour notifier un nouveau devoir
async function notifyNewHomework(studentMatricule, studentName, subject, title) {
  // Récupérer le parent de l'élève
  // ...
  
  return await sendNotificationToParent(
    parentMatricule,
    '📚 Nouveau devoir',
    `${studentName} a un nouveau devoir en ${subject}: ${title}`,
    {
      type: 'homework',
      page: 'homework',
      childId: studentMatricule,
      childName: studentName,
      subject: subject,
      title: title,
      timestamp: new Date().toISOString()
    }
  );
}

// Fonction pour notifier une nouvelle présence
async function notifyNewAttendance(studentMatricule, studentName, status, date) {
  // Récupérer le parent de l'élève
  // ...
  
  const statusText = status === 'present' ? 'présent' : 
                     status === 'absent' ? 'absent' : 'en retard';
  
  return await sendNotificationToParent(
    parentMatricule,
    '📅 Nouvelle présence',
    `${studentName} était ${statusText} le ${new Date(date).toLocaleDateString('fr-FR')}`,
    {
      type: 'attendance',
      page: 'presence-incidents',
      childId: studentMatricule,
      childName: studentName,
      status: status,
      date: date,
      timestamp: new Date().toISOString()
    }
  );
}

// Exporter les fonctions
module.exports = {
  sendNotificationToParent,
  notifyNewGrade,
  notifyNewIncident,
  notifyNewHomework,
  notifyNewAttendance
};