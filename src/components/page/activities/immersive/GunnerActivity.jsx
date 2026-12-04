import { ImmersiveBullet } from "../../../content/ImmersiveBullet";
import image from "../../../../assets/activities/snake_icon.png";

/**
 * Gunner activity card
 * @param {boolean} mobileMode whether to use mobile or desktop view
 * @param {boolean} darkMode whether to use dark or light mode
 * @param {*} activityController controller for activities
 * @returns Gunner activity card object
 */
export const GunnerActivity = ({ mobileMode, darkMode, activityController }) => {
  
  // Constants
  const title = "Gunner Defense";
  const subtitle = "Prevent predators from invading your home";
  
  // Render
  return (
    <ImmersiveBullet
      mobileMode={mobileMode}
      darkMode={darkMode}
      status={activityController.status}
      setStatus={activityController.setStatus}
      setActivity={activityController.setGunnerExists}
      title={title}
      subtitle={subtitle}
      iconLight={image}
      iconDark={image}
    />
  );
}