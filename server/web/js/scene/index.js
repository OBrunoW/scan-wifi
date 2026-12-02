import { Scene } from './scene.js';
import { Environment } from './environment.js';
import { BodyModelManager } from './body-model.js';

export function createScene(container) {
  const scene = new Scene(container);
  const environment = new Environment(scene);
  const bodies = new BodyModelManager(scene);

  scene.onUpdate((delta) => bodies.update(delta));
  scene.start();

  function update(state) {
    const room = state?.room;
    if (room?.width > 0 && room?.depth > 0) {
      environment.setRoom(room.width, room.depth);
    }
    bodies.setPeople(state?.people ?? []);
  }

  function dispose() {
    bodies.dispose();
    environment.dispose();
    scene.dispose();
  }

  return { update, dispose };
}
