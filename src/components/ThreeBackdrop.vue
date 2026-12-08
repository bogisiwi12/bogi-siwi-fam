<script setup>
import { onMounted, onUnmounted, ref } from 'vue'

const canvas = ref(null)
let renderer
let scene
let camera
let frameId
let resizeObserver
let objects = []
let pointer = { x: 0, y: 0 }
let reducedMotion = false
let particles

function updateLayout() {
  if (!renderer || !camera) return
  const width = window.innerWidth
  const height = window.innerHeight
  const aspect = width / height
  const mobile = width < 768
  camera.aspect = aspect
  camera.updateProjectionMatrix()
  renderer.setSize(width, height)

  // A portrait camera has a much narrower field of view, so keep the art
  // inside the screen and arrange it vertically on phones.
  const placements = mobile
    ? [[0, 1.9, -1], [0, -1.85, -2], [0.95, 0.05, -2.5]]
    : [[-3.7, 1.8, -1], [3.65, -1.8, -2], [3.05, 2.4, -3]]
  objects.forEach((object, index) => {
    object.position.set(...placements[index])
    object.scale.setScalar(mobile ? 1.25 : 1)
  })

  if (particles) {
    const viewHeight = 2 * Math.tan(THREE_FOV * Math.PI / 360) * camera.position.z
    const positions = particles.geometry.attributes.position.array
    for (let i = 0; i < positions.length; i += 3) {
      positions[i] = (Math.random() - 0.5) * viewHeight * aspect * 1.8
      positions[i + 1] = (Math.random() - 0.5) * viewHeight * 1.8
    }
    particles.geometry.attributes.position.needsUpdate = true
  }
}

const THREE_FOV = 45

function handlePointerMove(event) {
  pointer.x = (event.clientX / window.innerWidth - 0.5) * 2
  pointer.y = (event.clientY / window.innerHeight - 0.5) * 2
}

function handleVisibilityChange() {
  if (document.hidden) cancelAnimationFrame(frameId)
  else if (!reducedMotion) frameId = requestAnimationFrame(animate)
}

function animate() {
  if (!renderer || document.hidden) return
  frameId = requestAnimationFrame(animate)
  const elapsed = performance.now() * 0.00015
  for (const [index, object] of objects.entries()) {
    object.rotation.x = elapsed * (index % 2 ? -1 : 1) + pointer.y * 0.08
    object.rotation.y = elapsed * (index % 2 ? 1 : -1) + pointer.x * 0.08
  }
  renderer.render(scene, camera)
}

onMounted(async () => {
  reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  try {
    const {
      BufferAttribute,
      BufferGeometry,
      Group,
      IcosahedronGeometry,
      Mesh,
      MeshBasicMaterial,
      OctahedronGeometry,
      PerspectiveCamera,
      Points,
      PointsMaterial,
      Scene,
      TorusGeometry,
      WebGLRenderer
    } = await import('three')
    if (!canvas.value) return

    scene = new Scene()
    camera = new PerspectiveCamera(THREE_FOV, 1, 0.1, 100)
    camera.position.z = 8
    renderer = new WebGLRenderer({ canvas: canvas.value, alpha: true, antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
    renderer.setSize(window.innerWidth, window.innerHeight)
    renderer.setClearColor(0x000000, 0)

    const group = new Group()
    scene.add(group)
    const materials = [
      new MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.24 }),
      new MeshBasicMaterial({ color: 0x818cf8, wireframe: true, transparent: true, opacity: 0.19 }),
      new MeshBasicMaterial({ color: 0x22d3ee, wireframe: true, transparent: true, opacity: 0.2 })
    ]
    const geometries = [
      new IcosahedronGeometry(1.35, 1),
      new TorusGeometry(1.15, 0.012, 8, 80),
      new OctahedronGeometry(0.72, 1)
    ]
    const placements = [[-3.7, 1.8, -1], [3.65, -1.8, -2], [3.05, 2.4, -3]]
    objects = geometries.map((geometry, index) => {
      const mesh = new Mesh(geometry, materials[index])
      mesh.position.set(...placements[index])
      mesh.rotation.set(index * 0.7, index * 0.45, index * 0.25)
      group.add(mesh)
      return mesh
    })

    const particleCount = window.innerWidth < 768 ? 150 : 240
    const positions = new Float32Array(particleCount * 3)
    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 16
      positions[i * 3 + 1] = (Math.random() - 0.5) * 10
      positions[i * 3 + 2] = -Math.random() * 5
    }
    const particleGeometry = new BufferGeometry()
    particleGeometry.setAttribute('position', new BufferAttribute(positions, 3))
    particles = new Points(particleGeometry, new PointsMaterial({
      color: 0x60a5fa,
      size: window.innerWidth < 768 ? 0.04 : 0.025,
      transparent: true,
      opacity: window.innerWidth < 768 ? 0.58 : 0.42,
      sizeAttenuation: true
    }))
    scene.add(particles)

    resizeObserver = new ResizeObserver(updateLayout)
    resizeObserver.observe(document.documentElement)
    window.addEventListener('resize', updateLayout, { passive: true })
    updateLayout()
    window.addEventListener('pointermove', handlePointerMove, { passive: true })
    document.addEventListener('visibilitychange', handleVisibilityChange)

    if (reducedMotion) renderer.render(scene, camera)
    else frameId = requestAnimationFrame(animate)
  } catch (error) {
    // Keep the app usable if WebGL is unavailable or disabled.
    console.info('Decorative 3D background is unavailable:', error)
  }
})

onUnmounted(() => {
  cancelAnimationFrame(frameId)
  resizeObserver?.disconnect()
  window.removeEventListener('resize', updateLayout)
  window.removeEventListener('pointermove', handlePointerMove)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  if (scene) {
    scene.traverse((object) => {
      object.geometry?.dispose()
      if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose())
      else object.material?.dispose()
    })
  }
  renderer?.dispose()
})
</script>

<template>
  <canvas ref="canvas" class="three-backdrop" aria-hidden="true" />
</template>
