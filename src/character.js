/**
 * src/character.js
 * ตัวละครนักกีฬาสนุกเกอร์ 3D (Stylized Low-Poly) ยืนเล็งและถือไม้คิวตามมุมเล็ง
 * หน่วย: 1 unit = 100 mm (0.1 m)
 */

import * as THREE from 'three';

export function createPlayerCharacter() {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.7 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x271c19, roughness: 0.8 });
  const bowtieMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });

  // ขาซ้าย-ขวา
  const legGeo = new THREE.CylinderGeometry(0.7, 0.55, 8.5, 10);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-1.1, 4.25, 0);
  leftLeg.castShadow = true;
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(1.1, 4.25, 0);
  rightLeg.castShadow = true;
  group.add(rightLeg);

  // ส่วนลำตัวบน (เอนตัวไปข้างหน้าเวลาเล็ง)
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 8.5, 0);
  group.add(upperBody);

  // เสื้อเชิ้ต + เสื้อกั๊กนักกีฬา
  const torso = new THREE.Mesh(new THREE.BoxGeometry(3.4, 5.2, 2.0), vestMat);
  torso.position.set(0, 2.6, 0);
  torso.castShadow = true;
  upperBody.add(torso);

  const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.2, 2.08), shirtMat);
  shirtFront.position.set(0, 3.2, 0);
  upperBody.add(shirtFront);

  const bowtie = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.4, 2.15), bowtieMat);
  bowtie.position.set(0, 4.6, 0);
  upperBody.add(bowtie);

  // หัว + ผม
  const head = new THREE.Mesh(new THREE.SphereGeometry(1.35, 14, 14), skinMat);
  head.position.set(0, 6.4, 0.3);
  head.castShadow = true;
  upperBody.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(1.4, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hair.position.set(0, 6.55, 0.2);
  upperBody.add(hair);

  // แขนซ้าย (ยื่นไปข้างหน้าประคองไม้คิว)
  const armGeo = new THREE.CylinderGeometry(0.45, 0.38, 4.8, 8);
  const leftArm = new THREE.Mesh(armGeo, shirtMat);
  leftArm.position.set(-1.6, 3.6, 1.8);
  leftArm.rotation.x = Math.PI * 0.38;
  leftArm.rotation.z = -0.25;
  leftArm.castShadow = true;
  upperBody.add(leftArm);

  // แขนขวา (จับท้ายไม้คิว)
  const rightArm = new THREE.Mesh(armGeo, shirtMat);
  rightArm.position.set(1.7, 3.1, 0.4);
  rightArm.rotation.x = Math.PI * 0.18;
  rightArm.castShadow = true;
  upperBody.add(rightArm);

  /**
   * อัปเดตตำแหน่งและท่าทางตัวละคร
   * @param {number} cueX - พิกัด x ใน Three.js
   * @param {number} cueZ - พิกัด z ใน Three.js
   * @param {number} theta - มุมเล็ง (radians ในระบบโต๊ะ)
   * @param {boolean} isAiming - กำลังเล็งอยู่หรือไม่
   */
  function update(cueX, cueZ, theta, isAiming) {
    // ทิศทางการแทงใน Three.js: dirX = cos(theta), dirZ = -sin(theta)
    const dirX = Math.cos(theta);
    const dirZ = -Math.sin(theta);

    // ยืนห่างจากลูกขาวไปด้านหลัง
    const standBack = isAiming ? 11.5 : 15;
    group.position.set(cueX - dirX * standBack, -8.5, cueZ - dirZ * standBack);

    // หมุนตัวละครให้หันหน้าไปทางลูกขาว (แกน +Z ของตัวละครหันไปตาม dir)
    group.rotation.y = Math.atan2(dirX, dirZ);

    // ก้มตัวลงเล็งเมื่อ isAiming
    upperBody.rotation.x = isAiming ? 0.52 : 0.08;
  }

  return { group, update };
}
