import { 
          ActionSheetIOS, Alert, Image, Modal, Platform, 
          Pressable, ScrollView, StyleSheet, Text, TextInput, View
       } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useEffect, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { addDoc, collection, getDocs } from 'firebase/firestore';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { useRouter } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import Button from '@/components/ui/button';
import PlantDropdown from '@/components/ui/PlantDropdown';
import { auth, db } from '@/lib/firebase';

type Plant = {
  plant_id: string;
  plant_name: string;
  node_id: string;
  image_uri: string | null;
};

export default function HomeScreen() {
  const router = useRouter();
  const [modalVisible, setModalVisible] = useState(false);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [plantName, setPlantName] = useState('');
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const [plants, setPlants] = useState<Plant[]>([]);
  const [saving, setSaving] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => onAuthStateChanged(auth, (user) => {
    setCurrentUser(user);
    setAuthChecked(true);
  }), []);

  useEffect(() => {
    let active = true;

    async function loadPlants() {
      try {
        const snapshot = await getDocs(collection(db, 'plants'));
        const savedPlants = snapshot.docs.map((plantDoc) => {
          const data = plantDoc.data();
          return {
            plant_id: plantDoc.id,
            plant_name: typeof data.plant_name === 'string' ? data.plant_name : 'Unnamed plant',
            node_id: typeof data.node_id === 'string' ? data.node_id : '',
            image_uri: typeof data.image_uri === 'string' ? data.image_uri : null,
          };
        });
        if (active) setPlants(savedPlants);
      } catch (error) {
        console.error('Error loading plants:', error);
        Alert.alert('Could not load plants', 'Check your connection and Firestore access, then try again.');
      }
    }

    void loadPlants();
    return () => {
      active = false;
    };
  }, []);

  const handleCancelModal = () => {
    setPlantName('');
    setSelectedNode(null);
    setImageUri(null);
    setModalVisible(false);
  }

  const handleLogout = async () => {
    try {
      await signOut(auth);
      router.replace('/login');
    } catch (error) {
      console.error('Error signing out:', error);
      Alert.alert('Could not log out', 'Please try again.');
    }
  };

  const handleAddModal = async () => {
    const name = plantName.trim();
    if (!name) {
      Alert.alert('Plant name required', 'Enter a name before saving the plant.');
      return;
    }
    if (!selectedNode) {
      Alert.alert('Node required', 'Select a node before saving the plant.');
      return;
    }

    if (saving) return;
    setSaving(true);
    try {
      const plant = {
        plant_name: name,
        node_id: `node${selectedNode}`,
        image_uri: imageUri,
      };
      const savedPlant = await addDoc(collection(db, 'plants'), plant);
      setPlants((currentPlants) => [
        ...currentPlants,
        { plant_id: savedPlant.id, ...plant },
      ]);
      handleCancelModal();
    } catch (error) {
      console.error('Error saving plant:', error);
      Alert.alert('Could not save plant', 'Check your connection and Firestore access, then try again.');
    } finally {
      setSaving(false);
    }
  }

  const pickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled) {
        setImageUri(result.assets[0].uri);
      }
    } catch (error) {
      console.error('Unable to select an image:', error);
      Alert.alert('Image selection failed', 'Please try selecting the image again.');
    }
  };

  const takePhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          'Camera permission required',
          'Allow camera access to take a plant photo, or upload one from your photo library.'
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled) {
        setImageUri(result.assets[0].uri);
      }
    } catch (error) {
      console.error('Unable to take a photo:', error);
      Alert.alert('Camera unavailable', 'Please try again or upload a photo from your library.');
    }
  };

  const choosePhotoSource = () => {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ['Take photo', 'Choose from library', 'Cancel'],
          cancelButtonIndex: 2,
          title: 'Add a plant photo',
        },
        (buttonIndex) => {
          if (buttonIndex === 0) void takePhoto();
          if (buttonIndex === 1) void pickImage();
        }
      );
      return;
    }

    if (Platform.OS === 'android') {
      Alert.alert('Add a plant photo', 'Choose a source', [
        { text: 'Take photo', onPress: () => { void takePhoto(); } },
        { text: 'Choose from library', onPress: () => { void pickImage(); } },
        { text: 'Cancel', style: 'cancel' },
      ]);
      return;
    }

    void pickImage();
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ThemedView style={styles.heroSection}>

        <ThemedText type="subtitle" style={styles.title}>Your Plants</ThemedText>

        <ScrollView style={styles.plantList} contentContainerStyle={styles.plantListContent}>
          {plants.map((plant) => (
            <Pressable
              key={plant.plant_id}
              onPress={() => router.push({
                pathname: '/',
                params: { plantId: plant.plant_id },
              })}
              accessibilityRole="button"
              accessibilityLabel={`View ${plant.plant_name} details`}
              style={({ pressed }) => [
                styles.plantCard,
                pressed && styles.plantCardPressed,
              ]}
            >
              {plant.image_uri && (
                <Image source={{ uri: plant.image_uri }} style={styles.plantCardImage} />
              )}
              <View style={styles.plantDetails}>
                <ThemedText type="smallBold">{plant.plant_name}</ThemedText>
                {plant.node_id && <ThemedText type="small">{plant.node_id}</ThemedText>}
              </View>
            </Pressable>
          ))}
        </ScrollView>

        <Button
          title="Add Plant"
          onPress={() => {setModalVisible(true);}}
          style={styles.addPlantButton}
        />

        <View style={styles.authControls}>
          <View style={styles.authTag}>
            <View style={[
              styles.authIndicator,
              currentUser ? styles.signedInIndicator : styles.signedOutIndicator,
            ]} />
            <ThemedText
              type="small"
              numberOfLines={1}
              style={styles.authEmail}
            >
              {!authChecked
                ? 'Checking sign-in...'
                : currentUser
                  ? currentUser.email ?? 'Signed in'
                  : 'Not signed in'}
            </ThemedText>
          </View>
          {authChecked && currentUser && (
            <Pressable
              onPress={handleLogout}
              accessibilityRole="button"
              accessibilityLabel="Log out"
              hitSlop={8}
            >
              <ThemedText type="small" style={styles.logoutText}>Log out</ThemedText>
            </Pressable>
          )}
        </View>

        <Modal
          visible={modalVisible}
          animationType="slide"
          transparent={true}
          onRequestClose={handleCancelModal}
        >
          <View style={styles.modalBackdrop}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Add a plant!</Text>
            
            <TextInput
              placeholder="Enter plant name"
              style={styles.input}
              value={plantName}
              onChangeText={setPlantName}
            />

            <PlantDropdown 
              style={styles.dropdown}
              pStyle={styles.placeholderStyle}
              stStyle={styles.selectedTextStyle}
              inStyle={styles.inputSearchStyle}
              iStyle={styles.iconStyle}
              value={selectedNode}
              onChange={setSelectedNode}
            />    
            
            {imageUri && (
              <View style={styles.imagePreviewContainer}>
                <Image source={{ uri: imageUri }} style={styles.imagePreview} />
                <Button
                  title="Remove photo"
                  onPress={() => setImageUri(null)}
                  style={styles.removeImageButton}
                />
              </View>
            )}
            <Button
              title={imageUri ? 'Change photo' : 'Add a photo'}
              onPress={choosePhotoSource}
              style={styles.photoSourceButton}
            />
            <View style={styles.modalFooter}>
                <Button
                    title="Cancel"
                    onPress={handleCancelModal}
                    style={styles.cancelButton}
                />
                <Button
                    title={saving ? 'Saving...' : 'Save'}
                    onPress={handleAddModal}
                    style={styles.saveButton}
                />
            </View>
            
          </View>
        </View>
        </Modal>



          
        </ThemedView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    flexDirection: 'row',
  },
  safeArea: {
    flex: 1,
    paddingHorizontal: Spacing.four,
    alignItems: 'stretch',
    gap: Spacing.three,
    paddingBottom: Spacing.three,
    maxWidth: MaxContentWidth,
  },
  heroSection: {
    alignItems: 'flex-start',
    justifyContent: 'flex-start',
    flex: 1,
  },
  authControls: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.two,
    marginRight: Spacing.three,
    transform: [{ translateY: Spacing.two }],
  },
  authTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    maxWidth: '80%',
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    borderRadius: 12,
    backgroundColor: 'rgba(49, 91, 60, 0.08)',
  },
  authIndicator: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  signedInIndicator: {
    backgroundColor: '#4CAF50',
  },
  signedOutIndicator: {
    backgroundColor: '#8b918c',
  },
  authEmail: {
    flexShrink: 1,
    fontSize: 12,
    lineHeight: 16,
  },
  logoutText: {
    color: '#4CAF50',
    fontSize: 12,
    lineHeight: 16,
  },
  code: {
    textTransform: 'uppercase',
  },
  stepContainer: {
    gap: Spacing.three,
    alignSelf: 'stretch',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.four,
    borderRadius: Spacing.four,
  },
  title: {
    textAlign: 'center',
    alignSelf: 'stretch',
    paddingTop: Spacing.six,
    paddingLeft: Spacing.three,
    paddingBottom: Spacing.three,
    fontFamily: 'Arial',
  },
  addPlantButton: {
    alignSelf: 'center',
    borderRadius: 12,
    marginTop: 'auto',
    marginBottom: Spacing.four,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0, 0, 0, 0.5)",
  },
  modalContent: {
    width: "80%",
    padding: 18,
    borderRadius: 12,
    backgroundColor: "white",
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  modalFooter:{
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 24,
  },
  plantCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    marginVertical: 6,
    borderRadius: 12,
    backgroundColor: '#f1f6ef74',
  },
  plantCardPressed: {
    opacity: 0.7,
  },
  plantList: {
    alignSelf: 'stretch',
    flex: 1,
  },
  plantListContent: {
    paddingBottom: Spacing.three,
  },
  plantCardImage: {
    width: 64,
    height: 64,
    borderRadius: 8,
  },
  plantDetails: {
    flex: 1,
  },
  cancelButton: {
    flex: 1,
    marginRight: 8,
    backgroundColor: '#a70000',
  },
  saveButton: {
    flex: 1,
  },
  input: {
    height: 40,
    width: '70%',
    borderColor: 'green',
    alignSelf: 'center',
    textAlign: 'center',
    borderWidth: 2,
    borderRadius: 8,
    marginBottom: 12,
    paddingHorizontal: 8,
  },
  photoLabel: {
    color: '#315b3c',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  photoSourceButton: {
    alignSelf: 'center',
    marginBottom: 12,
  },
  removeImageButton: {
    flex: 1,
    marginLeft: 12,
    paddingHorizontal: Spacing.two,
    backgroundColor: '#a70000',
  },
  imagePreviewContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f6ef',
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
  },
  imagePreview: {
    width: 104,
    height: 96,
    borderRadius: 10,
    backgroundColor: '#dce8da',
  },
  dropdown: {
    height: 40,
    width: '70%',
    alignSelf: 'center',
    borderColor: 'green',
    borderWidth: 2,
    borderRadius: 8,
    paddingHorizontal: 8,
    marginBottom: 12,
  },
  placeholderStyle: {
    fontSize: 16,
    textAlign: 'center',
  },
  selectedTextStyle: {
    fontSize: 16,
  },
  inputSearchStyle: {
    height: 40,
    fontSize: 16,
  },
  iconStyle: {
    width: 20,
    height: 20,
  },
});
