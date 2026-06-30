import cv2
import mediapipe as mp

# Initialize MediaPipe Hands module
mp_hands = mp.solutions.hands
hands = mp_hands.Hands(
    static_image_mode=False,
    max_num_hands=2,  # Support detecting peace sign for up to 2 hands (e.g. couples)
    min_detection_confidence=0.5,
    min_tracking_confidence=0.5
)

def is_finger_up(tip_idx, pip_idx, landmarks):
    """
    Checks if a finger is extended by comparing the Y coordinate of the finger tip
    with the Y coordinate of the PIP (Proximal Interphalangeal) joint.
    Note: MediaPipe Y-axis goes from 0 (top) to 1 (bottom).
    """
    return landmarks[tip_idx].y < landmarks[pip_idx].y

def is_peace_sign(landmarks):
    """
    Detects peace sign (✌️):
    - Index finger (tip 8, PIP 6) is UP
    - Middle finger (tip 12, PIP 10) is UP
    - Ring finger (tip 16, PIP 14) is DOWN
    - Pinky finger (tip 20, PIP 18) is DOWN
    """
    index_up = is_finger_up(8, 6, landmarks)
    middle_up = is_finger_up(12, 10, landmarks)
    ring_up = is_finger_up(16, 14, landmarks)
    pinky_up = is_finger_up(20, 18, landmarks)
    
    return index_up and middle_up and not ring_up and not pinky_up

def main():
    # Access default system webcam
    cap = cv2.VideoCapture(0)
    
    print("Press 'ESC' key in the video window to quit.")
    print("Hold up a peace sign (✌️) to blur the camera feed!")
    
    while True:
        success, frame = cap.read()
        if not success:
            print("Failed to capture image from camera.")
            break
            
        # Flip the frame horizontally for a natural mirror effect
        frame = cv2.flip(frame, 1)
        
        # Convert BGR frame to RGB for MediaPipe processing
        rgb_frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        
        # Process the frame for hand landmarks
        result = hands.process(rgb_frame)
        
        peace_detected = False
        
        if result.multi_hand_landmarks:
            for hand_landmarks in result.multi_hand_landmarks:
                if is_peace_sign(hand_landmarks.landmark):
                    peace_detected = True
                    break
        
        # Apply Gaussian Blur effect if peace sign is detected
        if peace_detected:
            # Applying heavy blur (61x61 kernel size)
            frame = cv2.GaussianBlur(frame, (61, 61), 0)
            
        # Display the result window
        cv2.imshow("Foto Kita Blur ✌️", frame)
        
        # Break loop if 'ESC' key (27) is pressed
        if cv2.waitKey(1) & 0xFF == 27:
            break
            
    # Release assets
    cap.release()
    cv2.destroyAllWindows()

if __name__ == "__main__":
    main()
